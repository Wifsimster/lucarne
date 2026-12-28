import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { parseItem, type PlexItem, type PlexServerApi } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import { rememberItem, resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { rememberProgress, resetProgress } from '@lucarne/shared-ui/src/plex/playbackProgress';
import { currentItem, markWatched, resetWatchMarks, withStamps } from '@lucarne/shared-ui/src/plex/watchMarks';
import { watchedState } from '@lucarne/shared-ui/src/plex/watched';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import HomeContent from '@lucarne/shared-ui/src/screens/HomeContent';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { expectFocused, pressSettled, SupportedKeys } from '../test-support/remote';

const mockNavigate = jest.fn();
let mockKey = 'film';
const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(),
  nextEpisode: jest.fn(async () => null),
  setWatched: jest.fn(),
  continueWatching: jest.fn(),
  onDeck: jest.fn(async () => []),
  recentlyAdded: jest.fn(async () => []),
};

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: mockKey } }),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true, push: jest.fn() }),
  useIsFocused: () => true,
}));
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: () => ({
    api: mockApi,
    reachable: true,
    refresh: jest.fn(async () => undefined),
    signOut: jest.fn(),
    badges: null,
  }),
}));

const make = (extra: object): PlexItem => parseItem({ title: 'Titre', duration: 3000000, ...extra }) as PlexItem;
const film = (extra: object = {}) => make({ ratingKey: 'film', type: 'movie', title: 'Le film', ...extra });
const episode = (index: number, extra: object = {}) =>
  make({
    ratingKey: `e${index}`,
    type: 'episode',
    index,
    parentIndex: 1,
    parentRatingKey: 's1',
    grandparentRatingKey: 'serie',
    ...extra,
  });
const season = (viewedLeafCount: number) =>
  make({ ratingKey: 's1', type: 'season', index: 1, parentRatingKey: 'serie', leafCount: 3, viewedLeafCount });
const show = (viewedLeafCount: number) =>
  make({ ratingKey: 'serie', type: 'show', title: 'La série', leafCount: 6, viewedLeafCount });

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}
function defer<T>(): Deferred<T> {
  const out = {} as Deferred<T>;
  out.promise = new Promise<T>((resolve, reject) => Object.assign(out, { resolve, reject }));
  return out;
}
const api = mockApi as unknown as PlexServerApi;

beforeEach(() => {
  jest.clearAllMocks();
  resetProgress();
  resetWatchMarks();
  resetKnownItems();
  mockKey = 'film';
  mockApi.setWatched.mockResolvedValue(undefined);
});

describe('fiche affichée sans attendre', () => {
  it('un film déjà connu s’affiche et se lance pendant le chargement', async () => {
    mockApi.metadata.mockReturnValue(new Promise(() => undefined));
    rememberItem(film({ viewOffset: 60000 }));
    render(<DetailScreen />);
    expect(screen.getByRole('header', { name: 'Le film' })).toBeTruthy();
    expect(screen.queryByTestId('detail-loading')).toBeNull();
    await pressSettled(SupportedKeys.Enter);
    expect(mockNavigate).toHaveBeenLastCalledWith('Player', { ratingKey: 'film', offsetMs: 60000 });
  });

  it('une série connue : Lire est retenu, puis part dès que l’épisode est trouvé', async () => {
    mockKey = 'serie';
    const answer = defer<PlexItem>();
    mockApi.metadata.mockReturnValue(answer.promise);
    mockApi.children.mockImplementation(async (key: string) =>
      key === 'serie' ? [season(1)] : [episode(1, { viewCount: 1 }), episode(2)],
    );
    rememberItem(show(1));
    render(<DetailScreen />);
    expectFocused(copy.detail.play);
    expect(screen.queryByText(copy.detail.noSeason)).toBeNull();
    await pressSettled(SupportedKeys.Enter);
    expect(mockNavigate).not.toHaveBeenCalled();
    await act(async () => answer.resolve(show(1)));
    await waitFor(() => expect(mockNavigate.mock.calls).toEqual([['Player', { ratingKey: 'e2', offsetMs: 0 }]]));
    expectFocused('Lire S1 · É2');
  });

  it('sans élément connu, le squelette reste', () => {
    mockApi.metadata.mockReturnValue(new Promise(() => undefined));
    render(<DetailScreen />);
    expect(screen.getByTestId('detail-loading')).toBeTruthy();
  });
});

describe('marquer sans attendre', () => {
  it('un film change avant la réponse, et revient si le serveur refuse', async () => {
    const answer = defer<void>();
    mockApi.metadata.mockResolvedValue(film());
    mockApi.setWatched.mockReturnValue(answer.promise);
    render(<DetailScreen />);
    await screen.findByTestId('film-watched');
    await pressSettled(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    expectFocused(copy.detail.markUnwatched);
    await act(async () => answer.reject(new Error('HTTP 500')));
    expectFocused(copy.detail.markWatched);
    expect(screen.getByTestId('detail-notice')).toHaveTextContent(copy.detail.markFailed);
  });

  it('deux appuis rapides partent dans l’ordre, l’un après l’autre', async () => {
    const first = defer<void>();
    mockApi.setWatched.mockReturnValueOnce(first.promise);
    const one = markWatched(api, film(), true);
    const two = markWatched(api, currentItem(film()), false);
    expect(watchedState(currentItem(film())).watched).toBe(false);
    await act(async () => undefined);
    expect(mockApi.setWatched).toHaveBeenCalledTimes(1);
    first.resolve(undefined);
    await Promise.all([one, two]);
    expect(mockApi.setWatched.mock.calls).toEqual([
      ['film', true],
      ['film', false],
    ]);
  });

  it('un épisode compte pour sa saison et sa série ; une saison couvre ses épisodes et compte pour la série', async () => {
    void markWatched(api, episode(2), true);
    expect(currentItem(season(1)).viewedLeafCount).toBe(2);
    expect(currentItem(show(1)).viewedLeafCount).toBe(2);
    void markWatched(api, currentItem(season(1)), true);
    expect(currentItem(season(1)).viewedLeafCount).toBe(3);
    expect(currentItem(show(1)).viewedLeafCount).toBe(3);
    expect(currentItem(episode(3, { viewOffset: 5 }))).toMatchObject({ viewCount: 1, viewOffset: null });
    expect(currentItem(film())).toMatchObject({ viewCount: 0 });
  });

  it('une réponse demandée après le changement fait foi', async () => {
    const stamped = withStamps({ ...api, metadata: async () => film() });
    const before = (await stamped.metadata('film')) as PlexItem;
    await markWatched(api, before, true);
    expect(currentItem(before).viewCount).toBe(1);
    const after = (await stamped.metadata('film')) as PlexItem;
    expect(currentItem(after)).toBe(after);
  });
});

describe('positions au retour du lecteur', () => {
  it('la position locale s’affiche, une fin de lecture vaut « vu », et le dernier geste gagne', async () => {
    rememberProgress('film', 1500000, 3000000);
    expect(currentItem(film()).viewOffset).toBe(1500000);
    rememberProgress('film', 2900000, 3000000);
    expect(currentItem(film())).toMatchObject({ viewCount: 1, viewOffset: null });
    void markWatched(api, currentItem(film()), false);
    expect(currentItem(film())).toMatchObject({ viewCount: 0, viewOffset: null });
    rememberProgress('film', 60000, 3000000);
    expect(currentItem(film()).viewOffset).toBe(60000);
  });

  it('l’accueil montre un épisode marqué ailleurs sans recharger', async () => {
    mockApi.continueWatching.mockResolvedValue([episode(1), episode(2)]);
    render(
      <SpatialNavigationRoot>
        <HomeContent onOpen={jest.fn()} onChangeServer={jest.fn()} />
      </SpatialNavigationRoot>,
    );
    const card = await screen.findByTestId('row-resume-0');
    expect(within(card).queryByTestId('mark-watched', { includeHiddenElements: true })).toBeNull();
    await act(async () => markWatched(api, episode(1), true));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('row-resume-0')).getByTestId('mark-watched', { includeHiddenElements: true }),
      ).toBeTruthy(),
    );
    expect(mockApi.continueWatching).toHaveBeenCalledTimes(1);
  });
});

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { parseItem, type PlexItem } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import { progressOf, rememberProgress, resetProgress } from '@lucarne/shared-ui/src/plex/playbackProgress';
import { resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { resetWatchMarks } from '@lucarne/shared-ui/src/plex/watchMarks';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import { expectFocused, pressSettled, SupportedKeys } from '../test-support/remote';

const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(),
  nextEpisode: jest.fn(async () => null),
  setWatched: jest.fn(),
};

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: 'serie' } }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true, push: jest.fn() }),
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

const EPISODES = 2;
let seen: Record<number, number> = {};
const { markSeason, markShow, markShowConfirm, markFailed } = copy.detail;
const make = (extra: object): PlexItem => parseItem({ title: 'Titre', ...extra }) as PlexItem;

const open = async (count = 2) => {
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  seen = Object.fromEntries(numbers.map((n) => [n, 0]));
  mockApi.metadata.mockImplementation(async () =>
    make({
      ratingKey: 'serie',
      type: 'show',
      leafCount: count * EPISODES,
      viewedLeafCount: numbers.reduce((sum, n) => sum + seen[n], 0),
    }),
  );
  mockApi.children.mockImplementation(async (key: string) =>
    key === 'serie'
      ? numbers.map((index) =>
          make({
            ratingKey: `s${index}`,
            type: 'season',
            parentRatingKey: 'serie',
            index,
            leafCount: EPISODES,
            viewedLeafCount: seen[index],
          }),
        )
      : [1, 2].map((index) =>
          make({
            ratingKey: `${key}e${index}`,
            type: 'episode',
            parentRatingKey: key,
            grandparentRatingKey: 'serie',
            index,
            parentIndex: Number(key.slice(1)),
            viewCount: seen[Number(key.slice(1))] > 0 ? 1 : 0,
          }),
        ),
  );
  mockApi.setWatched.mockImplementation(async (key: string, watched: boolean) => {
    for (const n of numbers) if (key === 'serie' || key === `s${n}`) seen[n] = watched ? EPISODES : 0;
  });
  render(<DetailScreen />);
  await screen.findByTestId('episode-0');
};
const selected = (n: number) => screen.getByTestId(`season-${n}`).props.accessibilityState.selected;

beforeEach(() => {
  jest.clearAllMocks();
  resetProgress();
  resetWatchMarks();
  resetKnownItems();
});

describe('marquer une saison ou une série', () => {
  it('la saison affichée devient vue, reste affichée, et un second appui l’annule', async () => {
    await open();
    rememberProgress('s1e1', 1000, 90000);
    await pressSettled(SupportedKeys.Right);
    expectFocused(markSeason(true));
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('s1', true);
    await waitFor(() => expectFocused(markSeason(false)));
    expect(selected(1)).toBe(true);
    expect(screen.getByText('Lire S2 · É1')).toBeTruthy();
    expect(screen.getByTestId('episode-0').props.accessibilityLabel).toContain(copy.cards.watched);
    expect(progressOf('s1e1')).toBeNull();
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('s1', false);
    await waitFor(() => expectFocused(markSeason(true)));
  });

  it('la série demande un second appui, et quitter le bouton l’annule', async () => {
    await open();
    await pressSettled(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Right);
    expectFocused(markShow(true));
    await pressSettled(SupportedKeys.Enter);
    expectFocused(markShowConfirm);
    await pressSettled(SupportedKeys.Left);
    expect(screen.getByText(markShow(true))).toBeTruthy();
    expect(mockApi.setWatched).not.toHaveBeenCalled();
    await pressSettled(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched.mock.calls).toEqual([['serie', true]]);
    await waitFor(() => expectFocused(markShow(false)));
    expect(screen.getByText(markSeason(false))).toBeTruthy();
  });

  it('une seule saison : seulement le bouton de la série', async () => {
    await open(1);
    expect(screen.queryByTestId('season-watched')).toBeNull();
    expect(screen.getByTestId('show-watched')).toBeTruthy();
  });

  it('serveur qui refuse : rien ne change et la fiche le dit', async () => {
    await open();
    mockApi.setWatched.mockRejectedValue(new Error('HTTP 500'));
    await pressSettled(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    expect(await screen.findByText(markFailed)).toBeTruthy();
    expectFocused(markSeason(true));
  });
});

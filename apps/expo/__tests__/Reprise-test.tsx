import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { parseItem, type PlexItem } from '@lucarne/plex';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { usePlayerTimeline } from '@lucarne/shared-ui/src/hooks/usePlayerTimeline';
import HomeContent from '@lucarne/shared-ui/src/screens/HomeContent';
import { resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { resetWatchMarks } from '@lucarne/shared-ui/src/plex/watchMarks';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import {
  progressOf,
  rememberProgress,
  resetProgress,
  STOP_WAIT_MS,
  withProgress,
} from '@lucarne/shared-ui/src/plex/playbackProgress';
import { SupportedKeys, press } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(async () => []),
  selectStreams: jest.fn(),
  timeline: jest.fn(),
  continueWatching: jest.fn(),
  onDeck: jest.fn(async () => []),
  recentlyAdded: jest.fn(async () => []),
};
let mockFocused = true;
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: '42' } }),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true, push: jest.fn() }),
  useIsFocused: () => mockFocused,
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

const film = (viewOffset?: number): PlexItem =>
  parseItem({ ratingKey: '42', type: 'movie', title: 'Titre', duration: 7200000, viewOffset }) as PlexItem;

describe('reprise au retour du lecteur', () => {
  beforeEach(() => {
    resetProgress();
    resetWatchMarks();
    resetKnownItems();
    mockFocused = true;
    mockApi.metadata.mockReset();
    mockApi.timeline.mockReset();
    mockApi.continueWatching.mockReset();
  });

  it('recharge la fiche au retour et propose de reprendre', async () => {
    mockApi.metadata.mockResolvedValue(film());
    const view = render(<DetailScreen />);
    await waitFor(() => expect(screen.getByTestId('film-play')).toBeTruthy());
    expect(screen.queryByTestId('film-from-start')).toBeNull();

    mockFocused = false;
    view.rerender(<DetailScreen />);
    mockApi.metadata.mockResolvedValue(film(105000));
    mockFocused = true;
    view.rerender(<DetailScreen />);

    await waitFor(() => expect(screen.getByTestId('film-from-start')).toBeTruthy());
    expect(screen.getByText('Reprendre à 1:45')).toBeTruthy();
    expect(mockApi.metadata).toHaveBeenCalledTimes(2);
  });

  it('affiche la position de sortie avant la réponse du serveur', async () => {
    mockApi.metadata.mockResolvedValue(film());
    const view = render(<DetailScreen />);
    await waitFor(() => expect(screen.getByTestId('film-play')).toBeTruthy());

    mockFocused = false;
    view.rerender(<DetailScreen />);
    rememberProgress('42', 105000, 7200000);
    mockApi.metadata.mockReturnValue(new Promise(() => undefined));
    mockFocused = true;
    view.rerender(<DetailScreen />);

    expect(screen.getByText('Reprendre à 1:45')).toBeTruthy();
    await act(async () => undefined);
  });

  it('abandonne la position de sortie quand le serveur répond sans reprise', async () => {
    mockApi.metadata.mockResolvedValue(film());
    const view = render(<DetailScreen />);
    await waitFor(() => expect(screen.getByTestId('film-play')).toBeTruthy());

    mockFocused = false;
    view.rerender(<DetailScreen />);
    rememberProgress('42', 105000, 7200000);
    mockApi.metadata.mockResolvedValue(film());
    mockFocused = true;
    view.rerender(<DetailScreen />);

    await waitFor(() => expect(progressOf('42')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('film-from-start')).toBeNull());
  });

  it('fiche série : le bouton reprend l’épisode à la position de sortie avant la réponse du serveur', async () => {
    const show = parseItem({ ratingKey: '42', type: 'show', title: 'Série' }) as PlexItem;
    const season = parseItem({
      ratingKey: '50',
      type: 'season',
      title: 'Saison 1',
      index: 1,
      leafCount: 2,
    }) as PlexItem;
    const episode = parseItem({
      ratingKey: '51',
      type: 'episode',
      title: 'Pilote',
      index: 1,
      parentIndex: 1,
      duration: 2700000,
    }) as PlexItem;
    const serve = (item: PlexItem) =>
      mockApi.children.mockImplementation(async (key?: string) => (key === '42' ? [season] : [item]) as never);
    mockApi.metadata.mockResolvedValue(show);
    serve(episode);
    const view = render(<DetailScreen />);
    await waitFor(() => expect(screen.getByTestId('show-play')).toBeTruthy());
    expect(screen.queryByTestId('show-from-start')).toBeNull();

    mockFocused = false;
    view.rerender(<DetailScreen />);
    rememberProgress('51', 600000, 2700000);
    let answer: (item: PlexItem) => void = () => undefined;
    mockApi.metadata.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockFocused = true;
    view.rerender(<DetailScreen />);

    expect(screen.getByTestId('show-from-start')).toBeTruthy();
    mockNavigate.mockClear();
    press(SupportedKeys.Enter);
    expect(mockNavigate).toHaveBeenCalledWith('Player', { ratingKey: '51', offsetMs: 600000 });

    serve({ ...episode, viewOffset: 610000 });
    await act(async () => answer(show));
    await waitFor(() => expect(progressOf('51')).toBeNull());
    mockApi.children.mockImplementation(async () => []);
  });

  it('ne propose pas de reprendre un film presque terminé', () => {
    expect(withProgress(film(), { positionMs: 6600000, durationMs: 7200000 }).viewOffset).toBeNull();
    expect(withProgress(film(), { positionMs: 0, durationMs: 7200000 }).viewOffset).toBeNull();
    expect(withProgress(film(), { positionMs: 60000, durationMs: 7200000 }).viewOffset).toBe(60000);
  });

  it('un arrêt qui ne répond jamais retarde la fiche du plafond, pas davantage', async () => {
    mockApi.timeline.mockReturnValue(new Promise(() => undefined));
    mockApi.metadata.mockResolvedValue(film());
    let timeline: ReturnType<typeof usePlayerTimeline> | null = null;
    const Probe = () => {
      timeline = usePlayerTimeline('42', 7200000);
      return null;
    };
    const view = render(<Probe />);
    act(() => timeline!.sync('stopped', 105000));
    view.unmount();

    jest.useFakeTimers();
    try {
      render(<DetailScreen />);
      await act(async () => {
        jest.advanceTimersByTime(STOP_WAIT_MS - 100);
      });
      expect(mockApi.metadata).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      expect(mockApi.metadata).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('garde la position de sortie quand l’arrêt finit après le début du rechargement', async () => {
    let finishStop: () => void = () => undefined;
    mockApi.timeline.mockReturnValue(new Promise<void>((resolve) => (finishStop = resolve)));
    mockApi.metadata.mockResolvedValue(film());
    let timeline: ReturnType<typeof usePlayerTimeline> | null = null;
    const Probe = () => {
      timeline = usePlayerTimeline('42', 7200000);
      return null;
    };
    const view = render(
      <>
        <Probe />
        <DetailScreen />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('film-play')).toBeTruthy());

    mockFocused = false;
    view.rerender(
      <>
        <Probe />
        <DetailScreen />
      </>,
    );
    act(() => timeline!.sync('stopped', 105000));
    mockFocused = true;
    view.rerender(
      <>
        <Probe />
        <DetailScreen />
      </>,
    );

    expect(screen.getByText('Reprendre à 1:45')).toBeTruthy();
    expect(mockApi.metadata).toHaveBeenCalledTimes(1);

    mockApi.metadata.mockResolvedValue(film(105000));
    await act(async () => finishStop());
    await waitFor(() => expect(mockApi.metadata).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Reprendre à 1:45')).toBeTruthy();

    mockApi.metadata.mockResolvedValue(film(110000));
    mockFocused = false;
    view.rerender(
      <>
        <Probe />
        <DetailScreen />
      </>,
    );
    mockFocused = true;
    view.rerender(
      <>
        <Probe />
        <DetailScreen />
      </>,
    );
    await waitFor(() => expect(screen.getByText('Reprendre à 1:50')).toBeTruthy());
  });

  describe('accueil', () => {
    const homeItem = (ratingKey: string, viewOffset: number) =>
      parseItem({ ratingKey, type: 'movie', title: `Film ${ratingKey}`, duration: 7200000, viewOffset }) as PlexItem;
    const home = (focused: boolean) => (
      <SpatialNavigationRoot>
        <HomeContent onOpen={jest.fn()} onChangeServer={jest.fn()} isFocused={focused} />
      </SpatialNavigationRoot>
    );

    it('attend la fin de l’arrêt avant de recharger la rangée Reprendre', async () => {
      let finishStop: () => void = () => undefined;
      mockApi.timeline.mockReturnValue(new Promise<void>((resolve) => (finishStop = resolve)));
      mockApi.continueWatching.mockResolvedValue([homeItem('42', 60000)]);
      let timeline: ReturnType<typeof usePlayerTimeline> | null = null;
      const Probe = () => {
        timeline = usePlayerTimeline('42', 7200000);
        return null;
      };
      const view = render(
        <>
          <Probe />
          {home(true)}
        </>,
      );
      await waitFor(() => expect(screen.getByTestId('row-resume-0')).toBeTruthy());

      view.rerender(
        <>
          <Probe />
          {home(false)}
        </>,
      );
      act(() => timeline!.sync('stopped', 105000));
      mockApi.continueWatching.mockResolvedValue([homeItem('42', 105000)]);
      view.rerender(
        <>
          <Probe />
          {home(true)}
        </>,
      );
      await act(async () => undefined);
      expect(mockApi.continueWatching).toHaveBeenCalledTimes(1);

      await act(async () => finishStop());
      await waitFor(() => expect(mockApi.continueWatching).toHaveBeenCalledTimes(2));
    });

    it('garde le focus dans l’accueil quand la carte focalisée disparaît au rechargement', async () => {
      mockApi.continueWatching.mockResolvedValue([homeItem('1', 60000), homeItem('2', 60000)]);
      const view = render(home(true));
      await waitFor(() => expect(screen.getByTestId('row-resume-0')).toBeTruthy());
      await waitFor(() => expect(screen.queryAllByTestId('focus-lift').length).toBe(1));

      view.rerender(home(false));
      mockApi.continueWatching.mockResolvedValue([homeItem('2', 60000)]);
      view.rerender(home(true));
      await waitFor(() => expect(mockApi.continueWatching).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.queryByTestId('row-resume-1')).toBeNull());
      await waitFor(() => expect(screen.queryAllByTestId('focus-lift').length).toBe(1));
    });
  });
});

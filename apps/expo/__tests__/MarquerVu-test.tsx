import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { parseItem, type PlexItem, type PlexServerApi } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import { progressOf, rememberProgress, resetProgress } from '@lucarne/shared-ui/src/plex/playbackProgress';
import { resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { resetWatchMarks, withStamps } from '@lucarne/shared-ui/src/plex/watchMarks';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import { expectFocused, press, pressSettled, SupportedKeys } from '../test-support/remote';

const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(async () => []),
  nextEpisode: jest.fn(async () => null),
  setWatched: jest.fn(),
};
let mockServer: PlexServerApi;
let mockFocused = true;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: '42' } }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true, push: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: () => ({
    api: mockServer,
    reachable: true,
    refresh: jest.fn(async () => undefined),
    signOut: jest.fn(),
    badges: null,
  }),
}));

const { markWatched, markUnwatched, markFailed, fromStart, play, watched } = copy.detail;

const item = (extra: object): PlexItem =>
  parseItem({
    ratingKey: '42',
    type: 'episode',
    title: 'Titre',
    index: 4,
    parentIndex: 2,
    duration: 3000000,
    ...extra,
  }) as PlexItem;

async function open(extra: object) {
  mockApi.metadata.mockResolvedValue(item(extra));
  const view = render(<DetailScreen />);
  await screen.findByTestId('detail-screen');
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetProgress();
  resetWatchMarks();
  resetKnownItems();
  mockFocused = true;
  mockServer = withStamps(mockApi as unknown as PlexServerApi);
  mockApi.setWatched.mockResolvedValue(undefined);
});

describe('marquer un épisode vu ou non vu', () => {
  it('un épisode entamé devient vu, sans reprise, puis non vu, et garde le focus sur le bouton', async () => {
    await open({ viewOffset: 1080000 });
    rememberProgress('42', 1080000, 3000000);
    press(SupportedKeys.Right);
    press(SupportedKeys.Right);
    expectFocused(markWatched);
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('42', true);
    expectFocused(markUnwatched);
    expect(screen.queryByText(fromStart)).toBeNull();
    expect(screen.getByText(play)).toBeTruthy();
    expect(screen.getByText(new RegExp(`^${watched} ·`))).toBeTruthy();
    expect(progressOf('42')).toBeNull();
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('42', false);
    expectFocused(markWatched);
    expect(screen.queryByText(new RegExp(`^${watched} ·`))).toBeNull();
  });

  it('un épisode déjà vu propose de le marquer non vu', async () => {
    await open({ viewCount: 2 });
    expect(screen.getByText(markUnwatched)).toBeTruthy();
  });

  it('serveur qui refuse : rien ne change et la fiche le dit', async () => {
    mockApi.setWatched.mockRejectedValue(new Error('HTTP 500'));
    await open({});
    press(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    expect(screen.getByTestId('detail-notice')).toHaveTextContent(markFailed);
    expectFocused(markWatched);
    mockApi.setWatched.mockResolvedValue(undefined);
    await pressSettled(SupportedKeys.Enter);
    expect(screen.queryByTestId('detail-notice')).toBeNull();
    expectFocused(markUnwatched);
  });

  it('un second appui pendant l’envoi inverse le choix, envoyé après le premier', async () => {
    let finish: () => void = () => undefined;
    mockApi.setWatched.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    await open({});
    press(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    await pressSettled(SupportedKeys.Enter);
    expectFocused(markWatched);
    expect(mockApi.setWatched).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('42', false);
    expectFocused(markWatched);
  });

  it('au retour sur la fiche, l’état du serveur remplace le marquage', async () => {
    const view = await open({});
    press(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    mockFocused = false;
    view.rerender(<DetailScreen />);
    mockApi.metadata.mockResolvedValue(item({ viewCount: 0 }));
    mockFocused = true;
    view.rerender(<DetailScreen />);
    expect(await screen.findByText(markWatched)).toBeTruthy();
  });

  it('un film a le même bouton', async () => {
    await open({ type: 'movie' });
    await pressSettled(SupportedKeys.Right);
    expectFocused(markWatched);
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.setWatched).toHaveBeenLastCalledWith('42', true);
    expectFocused(markUnwatched);
  });
});

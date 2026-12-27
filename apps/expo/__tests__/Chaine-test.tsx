import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { parseItem, type PlexItem } from '@lucarne/plex';
import { isChannel, newestEpisodesFirst } from '@lucarne/shared-ui/src/plex/channelOrder';
import { resetProgress } from '@lucarne/shared-ui/src/plex/playbackProgress';
import { resetKnownItems } from '@lucarne/shared-ui/src/plex/knownItems';
import { resetWatchMarks } from '@lucarne/shared-ui/src/plex/watchMarks';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import { expectFocused, pressSettled, SupportedKeys } from '../test-support/remote';

const mockApi = { metadata: jest.fn(), children: jest.fn(), nextEpisode: jest.fn(async () => null) };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: 'chaine' } }),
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

const make = (extra: object): PlexItem => parseItem({ title: 'Titre', ...extra }) as PlexItem;
const show = (guid?: string) => make({ ratingKey: 'chaine', type: 'show', guid });
const season = (index: number) =>
  make({ ratingKey: `s${index}`, type: 'season', index, leafCount: 3, viewedLeafCount: 0 });
const video = (year: number, index: number, date?: string) =>
  make({
    ratingKey: `v${year}-${index}`,
    type: 'episode',
    title: `Vidéo ${index}`,
    parentIndex: year,
    index,
    originallyAvailableAt: date,
  });

const names = () =>
  screen
    .getAllByTestId(/^episode-\d+$/)
    .sort((a, b) => String(a.props.testID).localeCompare(String(b.props.testID)))
    .map((node) => String(node.props.accessibilityLabel).split(',')[0]);
const years = () => screen.getAllByTestId(/^season-\d+$/).map((node) => node.props.testID);

const open = async (guid?: string) => {
  mockApi.metadata.mockResolvedValue(show(guid));
  mockApi.children.mockImplementation(async (key: string) =>
    key === 'chaine'
      ? [season(0), season(2025), season(2026)]
      : [1, 2, 3].map((index) => video(Number(key.slice(1)), index)),
  );
  render(<DetailScreen />);
  await screen.findByTestId('episode-0');
};

beforeEach(() => {
  jest.clearAllMocks();
  resetProgress();
  resetWatchMarks();
  resetKnownItems();
});

describe('chaîne vidéo', () => {
  it('va du plus récent au plus ancien, et propose la vidéo la plus récente', async () => {
    await open('tv.plex.agents.none://chaine');
    expect(years()).toEqual(['season-2026', 'season-2025', 'season-0']);
    expect(names()).toEqual(['3 · Vidéo 3', '2 · Vidéo 2', '1 · Vidéo 1']);
    expectFocused('Lire S2026 · É3');
  });

  it('garde cet ordre en changeant d’année', async () => {
    await open();
    await pressSettled(SupportedKeys.Down);
    await pressSettled(SupportedKeys.Right);
    await pressSettled(SupportedKeys.Enter);
    expect(mockApi.children).toHaveBeenLastCalledWith('s2025');
    expect(names()).toEqual(['3 · Vidéo 3', '2 · Vidéo 2', '1 · Vidéo 1']);
  });

  it('une série du catalogue numérotée par années garde son ordre', async () => {
    await open('plex://show/abc');
    expect(years()).toEqual(['season-0', 'season-2025', 'season-2026']);
    expect(names()).toEqual(['1 · Vidéo 1', '2 · Vidéo 2', '3 · Vidéo 3']);
  });

  it('une série à saisons ordinaires n’est pas une chaîne', () => {
    expect(isChannel(show(), [season(1), season(2)])).toBe(false);
    expect(isChannel(show(), [season(0)])).toBe(false);
  });

  it('la date passe avant le numéro', () => {
    const list = [video(2026, 9, '2026-01-02'), video(2026, 1, '2026-05-01'), video(2026, 2, '2026-05-01')];
    expect(newestEpisodesFirst(list).map((item) => item.index)).toEqual([2, 1, 9]);
  });
});

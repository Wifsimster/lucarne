import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { EpisodeRelease, PlexItem } from '@lucarne/plex';
import { parseItem } from '@lucarne/plex';
import { releaseLabel } from '@lucarne/shared-ui/src/format';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';

const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(async (): Promise<PlexItem[]> => []),
  nextEpisode: jest.fn(async (): Promise<PlexItem | null> => null),
};
const mockClient = { releases: jest.fn(async (): Promise<EpisodeRelease[]> => []) };
const mockSession = { token: 'jeton-compte-factice' };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: '42' } }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true, push: jest.fn() }),
  useIsFocused: () => true,
}));
const mockPlex = {
  api: mockApi,
  client: mockClient,
  session: mockSession,
  reachable: true,
  refresh: jest.fn(async () => undefined),
  signOut: jest.fn(),
  badges: null,
};
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: () => mockPlex,
}));

const episode = parseItem({
  ratingKey: '42',
  type: 'episode',
  title: 'Le retour',
  index: 4,
  parentIndex: 2,
  grandparentTitle: 'Le Bureau',
  grandparentGuid: 'plex://show/abc123',
});
const show = parseItem({ ratingKey: '42', type: 'show', title: 'Le Bureau', guid: 'plex://show/abc123' });
const upcoming = { season: 2, episode: 5, date: '2999-01-03' };

const open = async (item: PlexItem | null) => {
  mockApi.metadata.mockResolvedValue(item);
  render(<DetailScreen />);
  await act(async () => undefined);
  await act(async () => undefined);
};

beforeEach(() => {
  mockApi.nextEpisode.mockReset().mockResolvedValue(null);
  mockClient.releases.mockReset().mockResolvedValue([upcoming]);
});

it('écrit la date en français, sans l’année en cours, et dit aujourd’hui et demain', () => {
  const now = new Date(2026, 11, 27, 22, 0);
  const label = (date: string) => releaseLabel({ season: 2, episode: 5, date }, now);
  expect(label('2026-12-27')).toBe('Prochain épisode : S2 · É5, aujourd’hui');
  expect(label('2026-12-28')).toBe('Prochain épisode : S2 · É5, demain');
  expect(label('2026-12-31')).toBe('Prochain épisode : S2 · É5, jeudi 31 décembre');
  expect(label('2027-01-01')).toBe('Prochain épisode : S2 · É5, vendredi 1er janvier 2027');
});

it('dernier épisode du serveur : la fiche annonce le prochain', async () => {
  await open(episode);
  expect(screen.getByTestId('detail-next-release')).toHaveTextContent(
    'Prochain épisode : S2 · É5, jeudi 3 janvier 2999',
  );
  expect(mockClient.releases).toHaveBeenCalledWith('jeton-compte-factice', 'abc123');
});

it('un épisode suivant est déjà sur le serveur : rien, et aucune demande à Plex', async () => {
  mockApi.nextEpisode.mockResolvedValue(episode);
  await open(episode);
  expect(screen.queryByTestId('detail-next-release')).toBeNull();
  expect(mockClient.releases).not.toHaveBeenCalled();
});

it('fiche série : annonce le prochain épisode', async () => {
  await open(show);
  expect(screen.getByTestId('detail-next-release')).toBeTruthy();
});

it('sans date annoncée, ou Plex injoignable, la fiche reste sans annonce', async () => {
  mockClient.releases.mockResolvedValue([]);
  await open(episode);
  expect(screen.queryByTestId('detail-next-release')).toBeNull();
  screen.unmount();
  mockClient.releases.mockRejectedValue(new Error('réseau'));
  await open(episode);
  expect(screen.getByTestId('detail-screen')).toBeTruthy();
  expect(screen.queryByTestId('detail-next-release')).toBeNull();
});

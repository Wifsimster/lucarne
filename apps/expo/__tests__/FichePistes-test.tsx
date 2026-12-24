import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { parseItem, type PlexItem } from '@lucarne/plex';
import { colors, motion } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import DetailScreen from '@lucarne/shared-ui/src/screens/DetailScreen';
import { expectFocused, press, SupportedKeys } from '../test-support/remote';

const mockApi = {
  metadata: jest.fn(),
  children: jest.fn(async () => []),
  selectStreams: jest.fn(),
};
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { ratingKey: '42' } }),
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

const film = (): PlexItem =>
  parseItem({
    ratingKey: '42',
    type: 'movie',
    title: 'Titre',
    Media: [
      {
        id: 1,
        container: 'mkv',
        videoCodec: 'h264',
        videoResolution: '1080',
        Part: [
          {
            id: 23,
            key: '/library/parts/23/1/file.mkv',
            Stream: [
              { id: 198, streamType: 2, codec: 'ac3', displayTitle: 'Anglais (AC3)', selected: true },
              { id: 199, streamType: 2, codec: 'aac', displayTitle: 'Français (AAC)' },
              { id: 201, streamType: 3, codec: 'pgs', displayTitle: 'Français' },
            ],
          },
        ],
      },
    ],
  }) as PlexItem;

async function openSheet() {
  mockApi.metadata.mockResolvedValue(film());
  render(<DetailScreen />);
  await screen.findByTestId('film-tracks');
  await press(SupportedKeys.Right);
  expectFocused(copy.detail.tracksButton);
  await act(async () => void press(SupportedKeys.Enter));
  expect(screen.getByTestId('tracks-sheet')).toBeTruthy();
}

beforeEach(() => {
  mockApi.selectStreams.mockReset();
  mockApi.selectStreams.mockResolvedValue(undefined);
});

describe('feuille Audio et sous-titres sur la fiche', () => {
  it('le bouton ouvre la feuille avec le focus sur l’audio choisi, Retour la ferme sans quitter la fiche', async () => {
    await openSheet();
    expect(within(screen.getByTestId('tracks-audio-198')).getByText('Anglais')).toHaveStyle({
      color: colors.onFocusFill,
    });
    await press(SupportedKeys.Back);
    const focusedLabels = screen
      .getAllByText(copy.detail.tracksButton)
      .filter((node) => StyleSheet.flatten(node.props.style)?.color === colors.onFocusFill);
    expect(focusedLabels).toHaveLength(1);
    expect(screen.getByTestId('detail-screen')).toBeTruthy();
    await act(async () => new Promise((resolve) => setTimeout(resolve, motion.sheet.closeMs + 100)));
    expect(screen.queryByTestId('tracks-sheet')).toBeNull();
  });

  it('choisir une piste audio l’enregistre sur la partie du fichier', async () => {
    await openSheet();
    await press(SupportedKeys.Down);
    await act(async () => void press(SupportedKeys.Enter));
    expect(mockApi.selectStreams).toHaveBeenCalledWith({ partId: 23, audioStreamID: 199 });
    expect(screen.getByTestId('tracks-audio-199').props.accessibilityState).toEqual({ selected: true });
  });

  it('choisir Aucun puis un sous-titre envoie subtitleStreamID 0 puis l’identifiant', async () => {
    await openSheet();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Down);
    await act(async () => void press(SupportedKeys.Enter));
    expect(mockApi.selectStreams).toHaveBeenLastCalledWith({ partId: 23, subtitleStreamID: 201 });
    await press(SupportedKeys.Up);
    await act(async () => void press(SupportedKeys.Enter));
    expect(mockApi.selectStreams).toHaveBeenLastCalledWith({ partId: 23, subtitleStreamID: 0 });
  });

  it('serveur qui refuse : le choix revient et la feuille le dit', async () => {
    mockApi.selectStreams.mockRejectedValue(new Error('HTTP 401'));
    await openSheet();
    await press(SupportedKeys.Down);
    await act(async () => void press(SupportedKeys.Enter));
    await waitFor(() => expect(screen.getByTestId('tracks-notice')).toHaveTextContent(copy.tracks.saveFailed));
    expect(screen.getByTestId('tracks-audio-198').props.accessibilityState).toEqual({ selected: true });
  });

  it('pendant que la feuille est ouverte, la fiche ne reçoit plus les flèches', async () => {
    await openSheet();
    await press(SupportedKeys.Left);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByTestId('tracks-sheet')).toBeTruthy();
  });
});

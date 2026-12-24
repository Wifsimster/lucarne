import React from 'react';
import { Platform } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { PlexItem, PlexTrack, PlexTracks } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import { HIDE_CONTROLS_MS } from '@lucarne/shared-ui/src/components/player/seek';
import { directChoiceOf, sideSubtitles } from '@lucarne/shared-ui/src/components/player/trackChange';
import PlayerScreen from '@lucarne/shared-ui/src/screens/PlayerScreen';
import { SupportedKeys, pressSettled as press } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const mockNavigation = {
  canGoBack: jest.fn(() => true),
  goBack: jest.fn(),
  replace: jest.fn(),
  addListener: jest.fn(() => () => undefined),
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: { ratingKey: '101', offsetMs: 0 } }),
  useIsFocused: () => true,
}));

const mockApi = {
  target: { uri: 'https://192.0.2.10:32400', token: 'jeton-factice' },
  selectStreams: jest.fn(async () => undefined),
};
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: jest.fn(() => ({ api: mockApi })),
}));

jest.mock('@lucarne/shared-ui/src/hooks/usePlayerTimeline', () => ({
  usePlayerTimeline: () => ({ sync: jest.fn() }),
}));
jest.mock('@lucarne/shared-ui/src/hooks/useNextEpisode', () => ({ useNextEpisode: () => null }));

const mockPlayback: { current: unknown } = { current: { status: 'loading' } };
jest.mock('@lucarne/shared-ui/src/hooks/usePlayback', () => ({ usePlayback: () => mockPlayback.current }));

interface VideoProps {
  onLoad: (duration: number) => void;
  audioIndex: number | null;
  subtitles: { title: string; format: string; uri: string }[];
  subtitleTitle: string | null;
}
const mockVideo: { props: VideoProps | null } = { props: null };
jest.mock('@lucarne/shared-ui/src/components/player/VideoPlayer', () => {
  const ReactActual = jest.requireActual('react');
  return {
    __esModule: true,
    default: ReactActual.forwardRef((props: VideoProps, ref: React.Ref<unknown>) => {
      mockVideo.props = props;
      ReactActual.useImperativeHandle(ref, () => ({ seek: jest.fn() }));
      return null;
    }),
  };
});

const track = (over: Partial<PlexTrack>): PlexTrack => ({
  id: 0,
  kind: 'audio',
  language: null,
  languageCode: null,
  title: null,
  displayTitle: null,
  codec: null,
  channels: null,
  forced: false,
  hearingImpaired: false,
  isDefault: false,
  selected: false,
  key: null,
  format: null,
  delivery: null,
  ...over,
});

const FRENCH = track({ id: 1, displayTitle: 'Français (AC3 5.1)', languageCode: 'fra' });
const ENGLISH = track({ id: 2, displayTitle: 'English (AAC Stéréo)', languageCode: 'eng' });
const SRT = track({
  id: 10,
  kind: 'subtitle',
  displayTitle: 'Français (SRT externe)',
  languageCode: 'fra',
  key: '/library/streams/10',
  format: 'srt',
  delivery: 'text',
});
const PGS = track({ id: 11, kind: 'subtitle', displayTitle: 'Français (PGS)', codec: 'pgs', delivery: 'burn' });

const tracksOf = (over: Partial<PlexTracks> = {}): PlexTracks => ({
  partId: 2001,
  audio: [FRENCH, ENGLISH],
  subtitles: [SRT, PGS],
  audioId: 1,
  subtitleId: null,
  ...over,
});

const applyTracks = jest.fn(() => false);
const needsServer = jest.fn(() => false);
const keepTracks = jest.fn();

function play(tracks: PlexTracks | null) {
  mockPlayback.current = {
    status: 'ready',
    item: { ratingKey: '101', type: 'movie', title: 'Sept lunes', duration: 5400000, media: [] } as unknown as PlexItem,
    url: 'https://192.0.2.10/film.mp4',
    mode: 'direct',
    startMs: 0,
    tracks,
    applyTracks,
    needsServer,
    keepTracks,
  };
  render(<PlayerScreen />);
  act(() => mockVideo.props?.onLoad(5400));
  act(() => {
    jest.advanceTimersByTime(HIDE_CONTROLS_MS);
  });
}

const openSheet = async () => {
  await press(SupportedKeys.Up);
  await press(SupportedKeys.Down);
  await press(SupportedKeys.Right);
  await press(SupportedKeys.Enter);
  expect(screen.getByTestId('tracks-sheet')).toBeTruthy();
};

const selected = (testID: string) => screen.getByTestId(testID).props.accessibilityState?.selected;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  applyTracks.mockClear();
  keepTracks.mockClear();
  needsServer.mockReset().mockReturnValue(false);
  mockApi.selectStreams.mockClear();
  Object.values(mockNavigation).forEach((mock) => mock.mockClear());
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('lecteur Android TV et web : Audio et sous-titres', () => {
  it('sans piste dans le fichier, aucune entrée dans les commandes', async () => {
    play(null);
    await press(SupportedKeys.Up);
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
    expect(screen.queryByTestId('player-tracks')).toBeNull();
  });

  it('au départ : aucune piste forcée, sous-titres coupés, la liste des fichiers externes est déjà fixée', () => {
    play(tracksOf());
    expect(mockVideo.props?.audioIndex).toBeNull();
    expect(mockVideo.props?.subtitleTitle).toBeNull();
    expect(mockVideo.props?.subtitles).toHaveLength(1);
  });

  it('seuls les sous-titres externes (avec fichier) sont proposés au lecteur : un sous-titre intégré est incrusté', () => {
    const embedded = track({ ...SRT, id: 12, key: null, delivery: 'burn' });
    play(tracksOf({ subtitles: [SRT, PGS, embedded], subtitleId: 10 }));
    expect(mockVideo.props?.subtitles).toEqual([
      expect.objectContaining({
        title: 'lucarne-10',
        format: 'srt',
        language: 'fr',
        uri: 'https://192.0.2.10:32400/library/streams/10?encoding=utf-8&X-Plex-Token=jeton-factice',
      }),
    ]);
  });

  it('la liste proposée au lecteur ne change pas avec le choix : la lecture garde sa position', async () => {
    play(tracksOf());
    const before = mockVideo.props?.subtitles;
    expect(before).toHaveLength(1);
    await openSheet();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(mockVideo.props?.subtitleTitle).toBe('lucarne-10');
    expect(mockVideo.props?.subtitles).toBe(before);
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Enter);
    expect(mockVideo.props?.subtitleTitle).toBeNull();
    expect(mockVideo.props?.subtitles).toBe(before);
    expect(applyTracks).not.toHaveBeenCalled();
  });

  it('reprend le choix gardé par Plex : seconde piste audio, sous-titre texte ; un sous-titre image gardé est ignoré', () => {
    play(tracksOf({ audioId: 2, subtitleId: 10 }));
    expect(mockVideo.props?.audioIndex).toBe(1);
    expect(mockVideo.props?.subtitleTitle).toBe('lucarne-10');
    expect(directChoiceOf(tracksOf({ subtitleId: 11 }))).toEqual({ audioId: 1, subtitleId: null });
    expect(sideSubtitles(tracksOf(), 'https://192.0.2.10:32400/', 'j')).toHaveLength(1);
  });

  it('l’entrée ouvre la feuille sans quitter la lecture, et cache les commandes', async () => {
    play(tracksOf());
    await openSheet();
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    expect(selected('tracks-audio-1')).toBe(true);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it('changer d’audio : le lecteur change de piste sans relancer, et Plex garde le choix', async () => {
    play(tracksOf());
    await openSheet();
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(selected('tracks-audio-2')).toBe(true);
    expect(mockVideo.props?.audioIndex).toBe(1);
    expect(applyTracks).not.toHaveBeenCalled();
    expect(keepTracks).toHaveBeenCalledWith({ audioStreamID: 2, subtitleStreamID: 0 });
    expect(mockApi.selectStreams).toHaveBeenCalledWith({ partId: 2001, audioStreamID: 2 });
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Enter);
    expect(selected('tracks-audio-1')).toBe(true);
    expect(mockVideo.props?.audioIndex).toBe(0);
  });

  it('piste audio illisible par l’appareil (DTS) : la lecture passe par le serveur, au lieu de rester muette', async () => {
    needsServer.mockReturnValue(true);
    applyTracks.mockReturnValueOnce(true);
    play(tracksOf());
    await openSheet();
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(needsServer).toHaveBeenCalledWith({ audioStreamID: 2, subtitleStreamID: 0 });
    expect(applyTracks).toHaveBeenCalledWith({ audioStreamID: 2, subtitleStreamID: 0 }, 0);
    await waitFor(() => expect(screen.queryByTestId('tracks-sheet')).toBeNull());
    await openSheet();
    expect(selected('tracks-audio-2')).toBe(true);
  });

  it('Android : la première piste est demandée au lecteur dès qu’il y en a plusieurs, sinon il choisit la langue seul', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    play(tracksOf());
    expect(mockVideo.props?.audioIndex).toBe(0);
    play(tracksOf({ audio: [FRENCH] }));
    expect(mockVideo.props?.audioIndex).toBeNull();
  });

  it('sous-titre texte puis Aucun : affiché puis coupé, sans relancer', async () => {
    play(tracksOf());
    await openSheet();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(selected('tracks-subtitle-10')).toBe(true);
    expect(mockVideo.props?.subtitleTitle).toBe('lucarne-10');
    expect(mockApi.selectStreams).toHaveBeenLastCalledWith({ partId: 2001, subtitleStreamID: 10 });
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Enter);
    expect(selected('tracks-subtitle-none')).toBe(true);
    expect(mockVideo.props?.subtitleTitle).toBeNull();
    expect(mockApi.selectStreams).toHaveBeenLastCalledWith({ partId: 2001, subtitleStreamID: 0 });
    expect(applyTracks).not.toHaveBeenCalled();
  });

  it('sous-titre image refusé : le dit, garde le choix d’avant et ne touche pas Plex', async () => {
    play(tracksOf());
    await openSheet();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(applyTracks).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('tracks-notice')).toHaveTextContent(copy.tracks.failed);
    expect(selected('tracks-subtitle-none')).toBe(true);
    expect(selected('tracks-subtitle-11')).toBe(false);
    expect(mockApi.selectStreams).not.toHaveBeenCalled();
  });

  it('Retour ferme la feuille d’abord, sans quitter le lecteur', async () => {
    play(tracksOf());
    await openSheet();
    await press(SupportedKeys.Back);
    await waitFor(() => expect(screen.queryByTestId('tracks-sheet')).toBeNull());
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });
});

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ActivityIndicator } from 'react-native';
import { motion } from '@lucarne/shared-ui';
import { LOADING_DELAY_MS } from '@lucarne/shared-ui/src/components/LoadingIndicator';
import type { PlexItem, PlexMarker } from '@lucarne/plex';
import PlayerScreen from '@lucarne/shared-ui/src/screens/PlayerScreen';
import { HIDE_CONTROLS_MS } from '@lucarne/shared-ui/src/components/player/seek';
import { SupportedKeys, expectFocused, press } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const mockLeaving: Array<() => void> = [];
const mockNavigation = {
  canGoBack: jest.fn(() => true),
  goBack: jest.fn(() => mockLeaving.slice().forEach((listener) => listener())),
  replace: jest.fn(),
  addListener: jest.fn((event: string, listener: () => void) => {
    if (event === 'beforeRemove') mockLeaving.push(listener);
    return () => {
      const at = mockLeaving.indexOf(listener);
      if (at >= 0) mockLeaving.splice(at, 1);
    };
  }),
};
const systemBack = () => act(() => mockNavigation.goBack());
const mockRoute = { params: { ratingKey: '212', offsetMs: 0 } };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  useRoute: () => mockRoute,
  useIsFocused: () => true,
}));

jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: jest.fn(() => ({ api: null })),
}));

const mockTimeline = { sync: jest.fn() };
jest.mock('@lucarne/shared-ui/src/hooks/usePlayerTimeline', () => ({ usePlayerTimeline: () => mockTimeline }));

const mockPlayback: { current: unknown } = { current: { status: 'loading' } };
jest.mock('@lucarne/shared-ui/src/hooks/usePlayback', () => ({ usePlayback: () => mockPlayback.current }));

const mockNext: { current: PlexItem | null } = { current: null };
jest.mock('@lucarne/shared-ui/src/hooks/useNextEpisode', () => ({ useNextEpisode: () => mockNext.current }));

interface VideoProps {
  startPositionMs?: number;
  onProgress: (time: number) => void;
  onLoad: (duration: number) => void;
  onEnd: () => void;
  onError: (code: number | null, message: string) => void;
}
const mockVideo: { props: VideoProps | null; seek: jest.Mock } = { props: null, seek: jest.fn() };
jest.mock('@lucarne/shared-ui/src/components/player/VideoPlayer', () => {
  const ReactActual = jest.requireActual('react');
  return {
    __esModule: true,
    default: ReactActual.forwardRef((props: VideoProps, ref: React.Ref<unknown>) => {
      mockVideo.props = props;
      ReactActual.useImperativeHandle(ref, () => ({ seek: mockVideo.seek }));
      return null;
    }),
  };
});

const DURATION_S = 2700;
const intro: PlexMarker = { type: 'intro', startMs: 10000, endMs: 56000 };
const credits: PlexMarker = { type: 'credits', startMs: 2400000, endMs: 2500000 };
const lastCredits: PlexMarker = { type: 'credits', startMs: 2600000, endMs: 2699500 };

const item = (markers: PlexMarker[], type: 'episode' | 'movie' = 'episode'): PlexItem =>
  ({
    ratingKey: '212',
    type,
    title: 'La fête du village',
    index: 4,
    parentIndex: 2,
    duration: DURATION_S * 1000,
    markers,
    media: [],
  }) as unknown as PlexItem;

const nextEpisode = { ratingKey: '213', type: 'episode', title: 'Le lendemain', index: 5, thumb: null } as PlexItem;

const elapse = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

const readyPlayback = (
  markers: PlexMarker[],
  type: 'episode' | 'movie' = 'episode',
  stream: Record<string, unknown> = {},
) => ({
  status: 'ready',
  item: item(markers, type),
  url: 'https://192.0.2.10/film.mp4',
  mode: 'direct',
  startMs: 0,
  stop: () => undefined,
  fallback: () => false,
  recover: () => false,
  ...stream,
});

function play(
  markers: PlexMarker[],
  next: PlexItem | null = null,
  type: 'episode' | 'movie' = 'episode',
  stream: Record<string, unknown> = {},
) {
  mockPlayback.current = readyPlayback(markers, type, stream);
  mockNext.current = next;
  render(<PlayerScreen />);
  act(() => mockVideo.props?.onLoad(DURATION_S));
  elapse(HIDE_CONTROLS_MS);
}

const at = (seconds: number) => act(() => mockVideo.props?.onProgress(seconds));
const prompt = () => screen.queryByTestId('skip-button');
const label = () => screen.getByTestId('skip-label').props.children as string;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  mockVideo.seek.mockClear();
  mockTimeline.sync.mockClear();
  mockLeaving.length = 0;
  Object.values(mockNavigation).forEach((mock) => mock.mockClear());
  mockRoute.params = { ratingKey: '212', offsetMs: 0 };
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('lecteur Android TV : flux du serveur', () => {
  const restartAt = jest.fn();
  const fallback = jest.fn(() => true);
  const recover = jest.fn(() => true);
  const streamAt = (startS: number) =>
    play([intro], null, 'movie', { mode: 'directStream', startMs: startS * 1000, restartAt, fallback, recover });

  beforeEach(() => {
    restartAt.mockClear();
    fallback.mockClear();
    recover.mockClear();
  });

  it('la position affichée part du début du flux, et OK sur le générique relance le flux à sa fin', () => {
    streamAt(5);
    at(5);
    expect(label()).toBe('Générique · encore 46 s');
    press(SupportedKeys.Enter);
    expect(mockVideo.seek).not.toHaveBeenCalled();
    expect(restartAt).not.toHaveBeenCalled();
    elapse(700);
    expect(restartAt).toHaveBeenCalledWith(56000);
  });

  it('une erreur en cours de flux reprend sur place, puis passe au plan suivant quand les reprises sont épuisées', () => {
    streamAt(100);
    at(20);
    act(() => mockVideo.props?.onError(2001, 'réseau'));
    expect(recover).toHaveBeenCalledWith(120000, 'player-error', 20);
    expect(fallback).not.toHaveBeenCalled();
    recover.mockReturnValueOnce(false);
    act(() => mockVideo.props?.onError(2001, 'réseau'));
    expect(fallback).toHaveBeenCalledWith(120000, 'player-error');
  });

  it('un flux refusé à l’ouverture passe au plan suivant à la position de reprise, pas au début', () => {
    mockPlayback.current = readyPlayback([], 'movie', { mode: 'directStream', startMs: 600000, fallback, recover });
    render(<PlayerScreen />);
    act(() => mockVideo.props?.onError(4001, 'décodeur'));
    expect(recover).not.toHaveBeenCalled();
    expect(fallback).toHaveBeenCalledWith(600000, 'player-error');
  });

  it('un fichier direct refusé à l’ouverture passe aussi au plan suivant à la position de reprise', () => {
    mockPlayback.current = readyPlayback([], 'movie', { startMs: 600000, fallback, recover });
    render(<PlayerScreen />);
    act(() => mockVideo.props?.onError(4001, 'conteneur'));
    expect(recover).not.toHaveBeenCalled();
    expect(fallback).toHaveBeenCalledWith(600000, 'player-error');
  });

  it('sans autre plan, la session du serveur est arrêtée avant de montrer l’erreur', () => {
    const stop = jest.fn();
    play([], null, 'movie', { mode: 'transcode', stop });
    act(() => mockVideo.props?.onError(4001, 'décodeur'));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Erreur du lecteur 4001 : décodeur.')).toBeTruthy();
  });

  it('une flèche pressée avant la première image ne relance pas le film au début', () => {
    mockPlayback.current = readyPlayback([], 'movie', { mode: 'directStream', startMs: 600000, restartAt });
    render(<PlayerScreen />);
    press(SupportedKeys.Right);
    elapse(700);
    expect(restartAt).not.toHaveBeenCalled();
    expect(mockVideo.seek).not.toHaveBeenCalled();
  });

  it('un flux repris du début par le lecteur après une coupure repart de la dernière position', () => {
    streamAt(600);
    at(1200);
    at(0);
    expect(recover).toHaveBeenCalledWith(1800000, 'flux interrompu', 1200);
  });

  it('une position négative du lecteur (durée inconnue) est ignorée', () => {
    streamAt(600);
    at(30);
    mockTimeline.sync.mockClear();
    at(-9223372036854775);
    expect(recover).not.toHaveBeenCalled();
    expect(mockTimeline.sync).not.toHaveBeenCalled();
  });

  it('une reprise ne décale pas deux fois : le flux part déjà de la bonne position', () => {
    streamAt(600);
    expect(mockVideo.props?.startPositionMs).toBe(0);
    expect(mockVideo.seek).not.toHaveBeenCalled();
    expect(mockTimeline.sync).toHaveBeenCalledWith('playing', 600000);
  });

  it('plusieurs appuis de suite ne relancent le flux qu’une fois, à la dernière position', () => {
    streamAt(600);
    at(0);
    press(SupportedKeys.Right);
    press(SupportedKeys.Right);
    elapse(700);
    expect(restartAt).toHaveBeenCalledTimes(1);
    expect(restartAt).toHaveBeenCalledWith(620000);
  });

  it('un flux coupé avant la fin reprend sur place, sans marquer le film comme vu', () => {
    streamAt(600);
    at(30);
    mockTimeline.sync.mockClear();
    act(() => mockVideo.props?.onEnd());
    expect(recover).toHaveBeenCalledWith(630000, 'flux interrompu', 30);
    expect(mockTimeline.sync).not.toHaveBeenCalledWith('stopped', expect.anything());
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it('la vraie fin du flux sort du lecteur', () => {
    streamAt(600);
    at(DURATION_S - 600);
    act(() => mockVideo.props?.onEnd());
    expect(recover).not.toHaveBeenCalled();
    expect(mockTimeline.sync).toHaveBeenCalledWith('stopped', DURATION_S * 1000);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('un saut en attente est abandonné quand le lecteur change de plan', () => {
    streamAt(600);
    at(0);
    press(SupportedKeys.Right);
    mockPlayback.current = { status: 'loading' };
    screen.rerender(<PlayerScreen />);
    elapse(700);
    expect(restartAt).not.toHaveBeenCalled();
  });
});

describe('lecteur Android TV et web : Passer le générique', () => {
  it('sans marqueur, aucun bouton', () => {
    play([]);
    at(30);
    expect(prompt()).toBeNull();
  });

  it('générique de début : le bouton apparaît dans la fenêtre avec le focus, OK saute à la fin sans montrer les commandes', () => {
    play([intro], null, 'movie');
    at(9);
    expect(prompt()).toBeNull();
    at(10);
    expect(label()).toBe('Générique · encore 46 s');
    expectFocused('Passer le générique');
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    press(SupportedKeys.Enter);
    expect(mockVideo.seek).toHaveBeenCalledTimes(1);
    expect(mockVideo.seek).toHaveBeenCalledWith(56);
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    elapse(motion.skip.fadeMs);
    expect(prompt()).toBeNull();
  });

  it('épisode : l’introduction passe seule après 5 s, sans appui', () => {
    play([intro]);
    at(10);
    expect(label()).toBe('Générique passé dans 5 s');
    expectFocused('Passer le générique');
    elapse(4000);
    expect(mockVideo.seek).not.toHaveBeenCalled();
    elapse(1000);
    expect(mockVideo.seek).toHaveBeenCalledWith(56);
  });

  it('épisode : une touche annule le passage automatique', () => {
    play([intro]);
    at(10);
    press(SupportedKeys.Right);
    mockVideo.seek.mockClear();
    elapse(10000);
    expect(mockVideo.seek).not.toHaveBeenCalledWith(56);
  });

  it('s’efface après le délai sans appui ; Droite le fait revenir et avance aussi', () => {
    play([intro], null, 'movie');
    at(12);
    elapse(motion.skip.idleMs);
    elapse(motion.skip.fadeMs);
    expect(prompt()).toBeNull();
    press(SupportedKeys.Right);
    expect(prompt()).not.toBeNull();
    expect(mockVideo.seek).toHaveBeenCalledTimes(1);
  });

  it('Haut cache le bouton et fait venir les commandes, jamais les deux ensemble', () => {
    play([intro]);
    at(12);
    press(SupportedKeys.Up);
    elapse(motion.skip.fadeMs);
    expect(prompt()).toBeNull();
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
  });

  it('Retour cache d’abord le bouton, sans quitter ni arrêter le lecteur', () => {
    play([intro]);
    at(12);
    mockTimeline.sync.mockClear();
    press(SupportedKeys.Back);
    elapse(motion.skip.fadeMs);
    expect(prompt()).toBeNull();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(mockTimeline.sync).not.toHaveBeenCalledWith('stopped', expect.anything());
  });

  it('Retour qui cache le bouton : la lecture continue d’être signalée ensuite', () => {
    play([intro]);
    at(12);
    press(SupportedKeys.Back);
    elapse(motion.skip.fadeMs);
    mockTimeline.sync.mockClear();
    at(40);
    expect(mockTimeline.sync).toHaveBeenCalledWith('playing', 40000);
    expect(mockTimeline.sync).not.toHaveBeenCalledWith('stopped', expect.anything());
  });

  it('Retour de la télécommande : le système quitte et l’arrêt part à la position courante', () => {
    play([]);
    at(300);
    mockTimeline.sync.mockClear();
    press(SupportedKeys.Back);
    systemBack();
    expect(mockTimeline.sync).toHaveBeenCalledWith('stopped', 300000);
    expect(mockTimeline.sync.mock.calls.filter(([state]) => state === 'stopped')).toHaveLength(1);
  });

  it('Retour matériel avec le bouton affiché : un premier retour le cache, le second arrête', () => {
    play([intro]);
    at(12);
    mockTimeline.sync.mockClear();
    press(SupportedKeys.Back);
    elapse(motion.skip.fadeMs);
    expect(mockTimeline.sync).not.toHaveBeenCalledWith('stopped', expect.anything());
    press(SupportedKeys.Back);
    systemBack();
    expect(mockTimeline.sync).toHaveBeenCalledWith('stopped', 12000);
  });

  it('Quitter envoie l’arrêt avant de revenir à la fiche', () => {
    play([]);
    at(300);
    press(SupportedKeys.Up);
    mockTimeline.sync.mockClear();
    const overlay = screen.getByTestId('video-overlay');
    fireEvent(overlay, 'accessibilityAction', { nativeEvent: { actionName: 'escape' } });
    expect(mockTimeline.sync).toHaveBeenCalledWith('stopped', 300000);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockTimeline.sync.mock.invocationCallOrder[0]).toBeLessThan(
      mockNavigation.goBack.mock.invocationCallOrder[0],
    );
  });

  it('reprise au milieu : la position de départ est celle de la reprise, pas zéro', () => {
    mockRoute.params = { ratingKey: '212', offsetMs: 600000 };
    play([{ type: 'intro', startMs: 0, endMs: 56000 }], null, 'episode', { startMs: 600000 });
    expect(mockVideo.props?.startPositionMs).toBe(600000);
    expect(mockVideo.seek).toHaveBeenCalledWith(600);
    expect(prompt()).toBeNull();
  });

  it('reprise ignorée par le lecteur : passe au plan suivant à la position de reprise, sans envoyer 0 à Plex', () => {
    const fallback = jest.fn(() => true);
    play([], null, 'episode', { startMs: 600000, fallback });
    at(0);
    at(2);
    expect(fallback).not.toHaveBeenCalled();
    at(4);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(600000, 'resume');
    for (const [, timeMs] of mockTimeline.sync.mock.calls) expect(timeMs).toBe(600000);
  });

  it('reprise honorée : la position suit le lecteur, sans changer de plan', () => {
    const fallback = jest.fn(() => true);
    play([], null, 'episode', { startMs: 600000, fallback });
    at(0);
    at(598);
    at(605);
    expect(fallback).not.toHaveBeenCalled();
    expect(mockTimeline.sync).toHaveBeenLastCalledWith('playing', 605000);
  });

  it('générique de fin avec suite : décompte, puis l’épisode suivant remplace le lecteur', () => {
    play([lastCredits], nextEpisode);
    at(2600);
    expect(label()).toBe(`Épisode suivant · dans ${motion.skip.countdownS} s`);
    expectFocused('Épisode suivant');
    elapse(motion.skip.countdownS * 1000);
    expect(mockNavigation.replace).toHaveBeenCalledTimes(1);
    expect(mockNavigation.replace).toHaveBeenCalledWith('Player', { ratingKey: '213', offsetMs: 0 });
  });

  it('OK sur Épisode suivant le lance tout de suite', () => {
    play([lastCredits], nextEpisode);
    at(2600);
    press(SupportedKeys.Enter);
    expect(mockNavigation.replace).toHaveBeenCalledTimes(1);
  });

  it('une touche autre qu’OK annule le décompte', () => {
    play([lastCredits], nextEpisode);
    at(2600);
    press(SupportedKeys.PlayPause);
    elapse(motion.skip.countdownS * 1000);
    expect(mockNavigation.replace).not.toHaveBeenCalled();
  });

  it('fin du flux pendant le décompte : l’épisode suivant démarre au lieu de revenir', () => {
    play([lastCredits], nextEpisode);
    at(2600);
    act(() => mockVideo.props?.onEnd());
    expect(mockNavigation.replace).toHaveBeenCalledTimes(1);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it('générique de fin sans suite, collé à la durée : arrête la lecture et revient à la fiche', () => {
    play([lastCredits], null, 'movie');
    at(2600);
    expect(label()).toBe('Générique · encore 100 s');
    press(SupportedKeys.Enter);
    expect(mockVideo.seek).not.toHaveBeenCalled();
    expect(mockTimeline.sync).toHaveBeenCalledWith('stopped', DURATION_S * 1000);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('commandes : Épisode suivant sous Reprendre, même sans générique, nommé avec le titre ; OK le lance', () => {
    play([], nextEpisode);
    press(SupportedKeys.Up);
    expect(screen.getByRole('button', { name: 'Épisode suivant, Le lendemain' })).toBeTruthy();
    press(SupportedKeys.Down);
    press(SupportedKeys.Right);
    expectFocused('Épisode suivant');
    press(SupportedKeys.Enter);
    expect(mockNavigation.replace).toHaveBeenCalledWith('Player', { ratingKey: '213', offsetMs: 0 });
  });

  it('commandes : sans épisode suivant, pas de bouton Épisode suivant', () => {
    play([]);
    press(SupportedKeys.Up);
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
    expect(screen.queryByTestId('player-next')).toBeNull();
  });

  it('générique de fin au milieu, sans suite : saute à sa fin', () => {
    play([credits]);
    at(2400);
    press(SupportedKeys.Enter);
    expect(mockVideo.seek).toHaveBeenCalledWith(2500);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });
});

describe('lecteur Android TV et web : fichier refusé par le lecteur', () => {
  it('dit que le fichier n’a pas pu être lu, avec Revenir en focus, au lieu d’un écran noir', () => {
    mockPlayback.current = readyPlayback([]);
    mockNext.current = null;
    render(<PlayerScreen />);
    act(() => mockVideo.props?.onError(4, 'format non pris en charge'));
    expect(screen.getByRole('header', { name: 'Ce fichier n’a pas pu être lu' })).toBeTruthy();
    expect(screen.getByText('Erreur du lecteur 4 : format non pris en charge.')).toBeTruthy();
    expectFocused('Revenir');
    press(SupportedKeys.Enter);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockTimeline.sync).not.toHaveBeenCalled();
  });

  it('une panne en cours de lecture signale l’arrêt à la position atteinte', () => {
    play([]);
    at(120);
    act(() => mockVideo.props?.onError(null, ''));
    expect(screen.getByText('Erreur du lecteur.')).toBeTruthy();
    press(SupportedKeys.Enter);
    expect(mockTimeline.sync).toHaveBeenLastCalledWith('stopped', 120000);
  });

  it('montre l’attente tant que la première image n’est pas là, commandes cachées', () => {
    mockPlayback.current = readyPlayback([]);
    render(<PlayerScreen />);
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
    elapse(LOADING_DELAY_MS);
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).not.toBeNull();
    act(() => mockVideo.props?.onLoad(DURATION_S));
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  });
});

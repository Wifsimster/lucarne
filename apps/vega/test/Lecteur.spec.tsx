import 'react-native';
import * as React from 'react';
import {Text} from 'react-native';
import {act, render, renderHook, screen} from '@testing-library/react-native';
import {BackHandler} from 'react-native';
import {NavigationContainer} from '@amazon-devices/react-navigation__native';
import {createNativeStackNavigator} from '@amazon-devices/react-navigation__native-stack';
import {PlayerScreen, configureRemoteControl} from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import {
  EXIT_DELAY_MS,
  usePlayerExit,
} from '@lucarne/shared-ui/src/hooks/usePlayerExit';
import {usePlayback} from '@lucarne/shared-ui/src/hooks/usePlayback';
import {useNextEpisode} from '@lucarne/shared-ui/src/hooks/useNextEpisode';
import {
  resetUnderrunMonitors,
  underrunMonitorFor,
} from '@lucarne/shared-ui/src/components/player/underruns';
import {STALL_TIMEOUT_MS} from '@lucarne/shared-ui/src/components/player/recovery';
import {HIDE_CONTROLS_MS} from '@lucarne/shared-ui/src/components/player/seek';
import {copy} from '@lucarne/shared-ui/src/copy';
import {motion} from '@lucarne/shared-ui';
import {VideoHandler} from '@lucarne/shared-ui/src/utils/VideoHandler.kepler';

type HwCallback = (component: unknown, event: Record<string, unknown>) => void;

const hardware: {callback?: HwCallback} = {};

jest.mock('react-native/Libraries/TV/TVEventHandler', () => {
  return class {
    enable(_component: unknown, callback: HwCallback) {
      hardware.callback = callback;
    }
    disable() {
      hardware.callback = undefined;
    }
  };
});

jest.mock('@lucarne/shared-ui/src/hooks/usePlayback', () => ({
  usePlayback: jest.fn(),
}));
jest.mock('@lucarne/shared-ui/src/hooks/useNextEpisode', () => ({
  useNextEpisode: jest.fn(() => null),
}));
const mockPlexApi: {current: unknown} = {current: null};
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: () => ({api: mockPlexApi.current}),
}));
const mockRenders = {skip: 0};
jest.mock('@lucarne/shared-ui/src/components/player/SkipPrompt', () => {
  const actual = jest.requireActual(
    '@lucarne/shared-ui/src/components/player/SkipPrompt',
  );
  const {createElement} = require('react');
  return {
    __esModule: true,
    default: (props: unknown) => {
      mockRenders.skip += 1;
      return createElement(actual.default, props);
    },
  };
});
const mockTimelineSync = jest.fn();
jest.mock('@lucarne/shared-ui/src/hooks/usePlayerTimeline', () => ({
  usePlayerTimeline: () => ({sync: mockTimelineSync}),
}));
jest.mock('@lucarne/shared-ui/src/utils/VideoHandler.kepler', () => ({
  VideoHandler: jest.fn(),
}));
jest.mock('@lucarne/shared-ui/src/utils/keplerApp.kepler', () => ({
  useKeplerApp: () => ({
    componentInstance: () => ({}),
    onBackground: (callback: (state: string) => void) => {
      (globalThis as {__appState?: typeof callback}).__appState = callback;
      return {remove: jest.fn()};
    },
  }),
}));

const readyBase = {
  mode: 'direct',
  startMs: 2472000,
  stop: jest.fn(),
  restartAt: jest.fn(),
  fallback: jest.fn(() => false),
  recover: jest.fn(() => false),
  degrade: jest.fn(() => false),
  noteStable: jest.fn(),
};

type Handler = () => boolean | null | undefined;

let subscriptions: Handler[] = [];

const pressBack = (): boolean => {
  let handled = false;
  act(() => {
    for (let i = subscriptions.length - 1; i >= 0; i--) {
      if (subscriptions[i]()) {
        handled = true;
        break;
      }
    }
  });
  return handled;
};

const keyDown = (key: SupportedKeys) =>
  act(() => RemoteControlManager.emitKeyDown(key));
const keyUp = (key: SupportedKeys) =>
  act(() => RemoteControlManager.emitKeyUp(key));
const hw = (eventType: string, eventKeyAction: number) =>
  act(() => hardware.callback?.(null, {eventType, eventKeyAction}));
const tap = (key: SupportedKeys) => {
  keyDown(key);
  keyUp(key);
};
const elapse = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

const keyDownThenRelease = (): boolean => {
  act(() => RemoteControlManager.emitKeyDown(SupportedKeys.Back));
  return pressBack();
};

beforeEach(() => {
  jest.useFakeTimers();
  resetUnderrunMonitors();
  subscriptions = [];
  (BackHandler.addEventListener as jest.Mock).mockClear();
  (BackHandler.addEventListener as jest.Mock).mockImplementation(
    (_event: string, handler: Handler) => {
      subscriptions.push(handler);
      return {
        remove: jest.fn(() => {
          subscriptions = subscriptions.filter((h) => h !== handler);
        }),
      };
    },
  );
});

afterEach(() => jest.useRealTimers());

describe('sortie du lecteur (issue #11)', () => {
  it('une pression de Retour (touche puis relâchement) libère et revient une seule fois', () => {
    const release = jest.fn();
    const goBack = jest.fn();
    renderHook(() => usePlayerExit(release, goBack));
    expect(keyDownThenRelease()).toBe(true);
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(release).toHaveBeenCalledTimes(1);
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it('Retour appuyé plusieurs fois ne revient qu’une fois et reste consommé', () => {
    const release = jest.fn();
    const goBack = jest.fn();
    renderHook(() => usePlayerExit(release, goBack));
    expect(pressBack()).toBe(true);
    expect(pressBack()).toBe(true);
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(release).toHaveBeenCalledTimes(1);
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it('libère le lecteur avant de revenir', () => {
    const order: string[] = [];
    renderHook(() =>
      usePlayerExit(
        () => order.push('release'),
        () => order.push('back'),
      ),
    );
    pressBack();
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS);
    });
    expect(order).toEqual(['release', 'back']);
  });

  it('annule le retour différé si l’écran est démonté avant la fin du délai', () => {
    const goBack = jest.fn();
    const {unmount} = renderHook(() => usePlayerExit(jest.fn(), goBack));
    pressBack();
    unmount();
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(goBack).not.toHaveBeenCalled();
  });
});

describe('écran du lecteur Vega', () => {
  const Stack = createNativeStackNavigator();
  const handlers = {
    release: jest.fn(),
    preBufferVideo: jest.fn(),
  };

  let nav: {navigate: (name: string) => void} | undefined;
  const Racine = ({navigation}: {navigation: typeof nav}) => {
    nav = navigation;
    return <Text>racine</Text>;
  };

  const mount = async () => {
    render(
      <NavigationContainer>
        <Stack.Navigator screenOptions={{headerShown: false}}>
          <Stack.Screen name="Racine" component={Racine as never} />
          <Stack.Screen
            name="Player"
            component={PlayerScreen as never}
            initialParams={{ratingKey: '900', offsetMs: 2472000}}
          />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(await screen.findByText('racine')).toBeTruthy();
    act(() => nav?.navigate('Player'));
    await act(async () => {});
  };

  beforeEach(() => {
    readyBase.stop.mockClear();
    readyBase.restartAt.mockClear();
    readyBase.fallback.mockClear();
    readyBase.fallback.mockImplementation(() => false);
    readyBase.recover.mockClear();
    readyBase.recover.mockImplementation(() => false);
    readyBase.degrade.mockClear();
    readyBase.degrade.mockImplementation(() => false);
    readyBase.noteStable.mockClear();
    handlers.release.mockClear();
    handlers.preBufferVideo.mockClear();
    mockTimelineSync.mockClear();
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => true,
    }));
  });

  it('affiche la raison quand le fichier est refusé, sans lancer le lecteur', async () => {
    (usePlayback as jest.Mock).mockReturnValue({
      status: 'failed',
      failure: {
        kind: 'refused',
        reason: 'container',
        facts: {
          container: 'mkv',
          video: 'hevc',
          audio: 'eac3',
          bitrateKbps: 9000,
          resolution: '4k',
        },
      },
    });
    await mount();
    expect(
      screen.getByText('Ce fichier ne peut pas encore être lu'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Conteneur MKV pas encore pris en charge (MP4 ou MOV attendus).',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Fichier : 4K · HEVC · Dolby Digital Plus · MKV'),
    ).toBeTruthy();
    expect(VideoHandler).not.toHaveBeenCalled();
  });

  it('prépare le lecteur à l’arrivée et le libère une seule fois au Retour', async () => {
    (usePlayback as jest.Mock).mockReturnValue({
      ...readyBase,
      status: 'ready',
      item: {
        ratingKey: '900',
        duration: 6720000,
        media: [],
      },
      url: 'https://h:32400/library/parts/1/f.mp4?X-Plex-Token=t',
      facts: {
        container: 'mp4',
        video: 'h264',
        audio: 'aac',
        bitrateKbps: 8000,
        resolution: '1080',
      },
    });
    await mount();
    await act(async () => {});
    expect(VideoHandler).toHaveBeenCalledTimes(1);
    expect(handlers.preBufferVideo).toHaveBeenCalledTimes(1);

    expect(keyDownThenRelease()).toBe(true);
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(handlers.release).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('racine')).toBeTruthy();
  });

  it('libère le lecteur et revient quand l’appli passe en arrière-plan', async () => {
    (usePlayback as jest.Mock).mockReturnValue({
      ...readyBase,
      status: 'ready',
      item: {ratingKey: '900', duration: 6720000, media: []},
      url: 'https://h:32400/library/parts/1/f.mp4?X-Plex-Token=t',
      facts: {
        container: 'mp4',
        video: 'h264',
        audio: 'aac',
        bitrateKbps: 8000,
        resolution: '1080',
      },
    });
    await mount();
    await act(async () => {});
    act(() =>
      (globalThis as {__appState?: (s: string) => void}).__appState?.(
        'background',
      ),
    );
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(handlers.release).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('racine')).toBeTruthy();
  });

  it('la première position envoyée à Plex reprend à l’offset, jamais à 0', async () => {
    (usePlayback as jest.Mock).mockReturnValue({
      ...readyBase,
      status: 'ready',
      item: {ratingKey: '900', duration: 6720000, media: []},
      url: 'https://h:32400/library/parts/1/f.mp4?X-Plex-Token=t',
      facts: {
        container: 'mp4',
        video: 'h264',
        audio: 'aac',
        bitrateKbps: 8000,
        resolution: '1080',
      },
    });
    await mount();
    await act(async () => {});
    const callbacks = (VideoHandler as unknown as jest.Mock).mock.calls[0][2];
    act(() => callbacks.onFirstFrame());
    expect(mockTimelineSync).toHaveBeenCalledWith('playing', 2472000);
    expect(mockTimelineSync).not.toHaveBeenCalledWith('playing', 0);
  });

  const mountReady = async (extra: Record<string, unknown> = {}) => {
    (usePlayback as jest.Mock).mockReturnValue({
      ...readyBase,
      status: 'ready',
      item: {ratingKey: '900', duration: 6720000, media: []},
      url: 'https://h:32400/video/:/transcode/universal/start.mkv?X-Plex-Token=t',
      facts: {
        container: 'mkv',
        video: 'h264',
        audio: 'eac3',
        bitrateKbps: 8000,
        resolution: '1080',
      },
      ...extra,
    });
    await mount();
    await act(async () => {});
    const calls = (VideoHandler as unknown as jest.Mock).mock.calls;
    return calls[calls.length - 1][2];
  };

  it('en remux, la position envoyée à Plex ajoute le décalage du flux à l’heure du lecteur', async () => {
    const callbacks = await mountReady({mode: 'directStream'});
    act(() => callbacks.onTime(12));
    act(() => callbacks.onFirstFrame());
    expect(mockTimelineSync).toHaveBeenCalledWith('playing', 2484000);
  });

  it('en remux, la durée de Plex borne le saut, pas celle du lecteur', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    tap(SupportedKeys.FastForward);
    act(() => {
      jest.advanceTimersByTime(700);
    });
    expect(restartAt).toHaveBeenCalledWith(2472000 + 10000);
  });

  it('en remux, un saut relance le flux au bon endroit après une courte pause', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    tap(SupportedKeys.FastForward);
    tap(SupportedKeys.FastForward);
    expect(restartAt).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(700);
    });
    expect(restartAt).toHaveBeenCalledTimes(1);
    expect(restartAt).toHaveBeenCalledWith(2472000 + 20000);
  });

  it('en remux, onTime pendant l’attente ne fait ni reculer le compteur ni perdre la cible', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    tap(SupportedKeys.FastForward);
    act(() => callbacks.onTime(0.25));
    tap(SupportedKeys.FastForward);
    act(() => callbacks.onTime(0.5));
    act(() => {
      jest.advanceTimersByTime(700);
    });
    expect(restartAt).toHaveBeenCalledTimes(1);
    expect(restartAt).toHaveBeenCalledWith(2492000);
  });

  it('un saut en remux ne journalise ni arrêt ni sortie, seule la vraie sortie le fait', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    act(() => callbacks.onFirstFrame());
    mockTimelineSync.mockClear();
    tap(SupportedKeys.FastForward);
    act(() => {
      jest.advanceTimersByTime(700);
    });
    expect(restartAt).toHaveBeenCalledTimes(1);
    screen.unmount();
    expect(mockTimelineSync).not.toHaveBeenCalledWith(
      'stopped',
      expect.anything(),
    );
  });

  it('en lecture directe, un saut passe par le lecteur sans relancer de flux', async () => {
    const seek = jest.fn();
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => true,
      seek,
    }));
    const callbacks = await mountReady();
    act(() => callbacks.onMetadata(6720));
    tap(SupportedKeys.FastForward);
    expect(seek).not.toHaveBeenCalled();
    elapse(700);
    expect(seek).toHaveBeenCalledWith(2482);
    elapse(2000);
    expect(readyBase.restartAt).not.toHaveBeenCalled();
  });

  const mountDirect = async () => {
    const seek = jest.fn();
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => true,
      seek,
    }));
    const callbacks = await mountReady();
    act(() => callbacks.onMetadata(6720));
    return {seek, callbacks};
  };

  const mountIgnoringSeek = async (fallback: jest.Mock) => {
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => false,
      seek: jest.fn(),
    }));
    const callbacks = await mountReady({fallback});
    act(() => callbacks.onMetadata(6720));
    act(() => callbacks.onTime(2472));
    return callbacks;
  };

  const mountPlaying = async (extra: Record<string, unknown> = {}) => {
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => false,
      seek: jest.fn(),
    }));
    const callbacks = await mountReady({mode: 'transcode', ...extra});
    act(() => callbacks.onMetadata(6720));
    act(() => callbacks.onTime(0));
    act(() => callbacks.onFirstFrame());
    return callbacks;
  };

  it('trois coupures en 30 s demandent une descente de qualité à la position courante', async () => {
    const degrade = jest.fn(() => true);
    const callbacks = await mountPlaying({degrade});
    act(() => callbacks.onTime(8));
    act(() => callbacks.onUnderrun());
    elapse(5000);
    act(() => callbacks.onUnderrun());
    expect(degrade).not.toHaveBeenCalled();
    elapse(5000);
    act(() => callbacks.onUnderrun());
    expect(degrade).toHaveBeenCalledTimes(1);
    expect(degrade).toHaveBeenCalledWith(2480000, 'underruns');
  });

  it('des attentes de 8 s espacées de 20 s, sans coupure rapprochée, finissent par demander la descente', async () => {
    const degrade = jest.fn(() => true);
    const callbacks = await mountPlaying({degrade});
    for (let i = 0; i < 2; i += 1) {
      act(() => callbacks.onBuffering(true));
      elapse(8000);
      act(() => callbacks.onBuffering(false));
      elapse(12000);
    }
    expect(degrade).not.toHaveBeenCalled();
    act(() => callbacks.onBuffering(true));
    elapse(8000);
    act(() => callbacks.onBuffering(false));
    expect(degrade).toHaveBeenCalledTimes(1);
    expect(degrade).toHaveBeenCalledWith(expect.any(Number), 'underruns');
  });

  it('une pause au milieu d’une attente ne compte pas comme attente', async () => {
    const degrade = jest.fn(() => true);
    const callbacks = await mountPlaying({degrade});
    act(() => callbacks.onBuffering(true));
    elapse(4000);
    act(() => callbacks.onPlayingChange(false));
    elapse(15000);
    act(() => callbacks.onPlayingChange(true));
    elapse(4000);
    act(() => callbacks.onBuffering(false));
    expect(degrade).not.toHaveBeenCalled();
    act(() => callbacks.onBuffering(true));
    elapse(13000);
    act(() => callbacks.onBuffering(false));
    expect(degrade).toHaveBeenCalledTimes(1);
  });

  it('un nouveau rendu de l’ancien écran ne remplace pas le moniteur du lecteur suivant', async () => {
    const callbacks = await mountPlaying({});
    const next = underrunMonitorFor('901', 'transcode');
    next.note(0);
    act(() => callbacks.onPlayingChange(false));
    act(() => callbacks.onPlayingChange(true));
    expect(underrunMonitorFor('901', 'transcode')).toBe(next);
  });

  it('en copie directe, deux coupures à 45 s d’écart demandent la descente, même après un remontage', async () => {
    const degrade = jest.fn(() => true);
    const first = await mountPlaying({degrade, mode: 'direct'});
    act(() => first.onUnderrun());
    screen.unmount();
    elapse(45000);
    const second = await mountPlaying({degrade, mode: 'direct'});
    act(() => second.onUnderrun());
    expect(degrade).toHaveBeenCalledTimes(1);
  });

  it('ne compte pas les coupures espacées de plus de 30 s', async () => {
    const degrade = jest.fn(() => true);
    const callbacks = await mountPlaying({degrade});
    for (let i = 0; i < 5; i += 1) {
      act(() => callbacks.onUnderrun());
      elapse(31000);
    }
    expect(degrade).not.toHaveBeenCalled();
  });

  it('ne compte pas les coupures avant la première image ni en pause', async () => {
    const degrade = jest.fn(() => true);
    (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
      ...handlers,
      stage: 'initialisation',
      isPaused: () => true,
      seek: jest.fn(),
    }));
    const callbacks = await mountReady({mode: 'transcode', degrade});
    act(() => callbacks.onMetadata(6720));
    for (let i = 0; i < 4; i += 1) act(() => callbacks.onUnderrun());
    act(() => callbacks.onFirstFrame());
    for (let i = 0; i < 4; i += 1) act(() => callbacks.onUnderrun());
    expect(degrade).not.toHaveBeenCalled();
  });

  it('une descente refusée laisse la lecture en place et reprend le compte', async () => {
    const degrade = jest.fn(() => false);
    const callbacks = await mountPlaying({degrade});
    for (let i = 0; i < 3; i += 1) act(() => callbacks.onUnderrun());
    expect(degrade).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 3; i += 1) act(() => callbacks.onUnderrun());
    expect(degrade).toHaveBeenCalledTimes(2);
  });

  it('signale une lecture stable une seule fois après le seuil, et la remet à zéro sur une coupure', async () => {
    const noteStable = jest.fn();
    const callbacks = await mountPlaying({noteStable});
    for (let t = 1; t <= 299; t += 1) act(() => callbacks.onTime(t));
    expect(noteStable).not.toHaveBeenCalled();
    act(() => callbacks.onUnderrun());
    act(() => callbacks.onTime(400));
    for (let t = 401; t <= 701; t += 1) act(() => callbacks.onTime(t));
    expect(noteStable).toHaveBeenCalledTimes(1);
    act(() => callbacks.onTime(800));
    act(() => callbacks.onTime(801));
    expect(noteStable).toHaveBeenCalledTimes(1);
  });

  it('ne redessine pas l’écran à chaque position quand rien n’est affiché', async () => {
    const callbacks = await mountPlaying({});
    elapse(30000);
    const before = mockRenders.skip;
    for (let i = 1; i <= 40; i += 1) act(() => callbacks.onTime(i * 0.25));
    expect(mockRenders.skip).toBe(before);
  });

  it('commandes affichées : un seul rendu par seconde, pas par position', async () => {
    const callbacks = await mountPlaying({});
    elapse(30000);
    tap(SupportedKeys.Down);
    await act(async () => {});
    act(() => callbacks.onTime(90));
    const before = mockRenders.skip;
    for (let i = 1; i <= 4; i += 1) act(() => callbacks.onTime(90 + i * 0.2));
    expect(mockRenders.skip - before).toBe(0);
    act(() => callbacks.onTime(91.2));
    expect(mockRenders.skip - before).toBe(1);
  });

  it('commandes : temps écoulé et restant, masquées après HIDE_CONTROLS_MS puis retirées après le fondu', async () => {
    const callbacks = await mountPlaying({});
    elapse(30000);
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    tap(SupportedKeys.Down);
    await act(async () => {});
    act(() => callbacks.onTime(90));
    expect(screen.getByTestId('player-elapsed')).toBeTruthy();
    expect(screen.getByText('42:42')).toBeTruthy();
    expect(screen.getByText('−1:09:18')).toBeTruthy();
    expect(screen.queryByText(copy.player.exit)).toBeNull();
    elapse(HIDE_CONTROLS_MS - 1);
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
    elapse(1);
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    expect(
      screen.getByTestId('video-overlay-sortie', {includeHiddenElements: true}),
    ).toBeTruthy();
    elapse(motion.player.fadeOutMs);
    expect(
      screen.queryByTestId('video-overlay-sortie', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
  });

  it('en direct, un saut que le lecteur ignore bascule sur le remux à la cible', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    hw('right', 0);
    hw('right', 1);
    hw('right', 0);
    hw('right', 1);
    elapse(700);
    act(() => callbacks.onTime(2473));
    elapse(1500);
    act(() => callbacks.onTime(2475));
    expect(fallback).not.toHaveBeenCalled();
    elapse(2500);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(2492000, 'seek');
  });

  it('en direct, un lecteur qui revient au début après le saut bascule sur le remux à la cible', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    hw('right', 0);
    hw('right', 1);
    elapse(700);
    act(() => callbacks.onTime(0));
    elapse(1500);
    act(() => callbacks.onTime(1.5));
    elapse(2500);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(2482000, 'seek');
  });

  describe('reprise en lecture directe', () => {
    const mountResuming = async (fallback = jest.fn(() => true)) => {
      const seek = jest.fn();
      const play = jest.fn();
      (VideoHandler as unknown as jest.Mock).mockImplementation(
        (ref: {current: unknown}) => {
          ref.current = {
            setSurfaceHandle: jest.fn(),
            clearSurfaceHandle: jest.fn(),
          };
          return {
            ...handlers,
            stage: 'initialisation',
            isPaused: () => false,
            seek,
            play,
          };
        },
      );
      const callbacks = await mountReady({fallback});
      const showSurface = () =>
        act(() =>
          screen
            .getByTestId('kepler-video-surface-view')
            .props.onSurfaceViewCreated('surface'),
        );
      return {callbacks, seek, play, fallback, showSurface};
    };

    it('une position 0 reçue avant la surface ne fait pas repartir au début', async () => {
      const {callbacks, seek, play, showSurface} = await mountResuming();
      act(() => callbacks.onMetadata(6720));
      act(() => callbacks.onTime(0));
      showSurface();
      expect(seek).toHaveBeenCalledWith(2472);
      expect(play).toHaveBeenCalledTimes(1);
    });

    it('un lecteur qui ignore la reprise bascule sur le remux à la position de reprise, sans envoyer 0 à Plex', async () => {
      const {callbacks, fallback, showSurface} = await mountResuming();
      act(() => callbacks.onMetadata(6720));
      showSurface();
      act(() => callbacks.onTime(0));
      act(() => callbacks.onFirstFrame());
      act(() => callbacks.onTime(2));
      expect(fallback).not.toHaveBeenCalled();
      act(() => callbacks.onTime(4));
      act(() => callbacks.onTime(4.5));
      expect(fallback).toHaveBeenCalledTimes(1);
      expect(fallback).toHaveBeenCalledWith(2472000, 'resume');
      for (const [, timeMs] of mockTimelineSync.mock.calls)
        expect(timeMs).toBe(2472000);
    });

    it('une reprise honorée, même un peu avant la cible, ne bascule pas', async () => {
      const {callbacks, fallback, showSurface} = await mountResuming();
      act(() => callbacks.onMetadata(6720));
      showSurface();
      act(() => callbacks.onTime(0));
      act(() => callbacks.onFirstFrame());
      act(() => callbacks.onTime(2466));
      act(() => callbacks.onTime(2480));
      expect(fallback).not.toHaveBeenCalled();
      expect(mockTimelineSync).toHaveBeenLastCalledWith('playing', 2480000);
    });

    it('sans autre plan, la lecture continue et sa vraie position est envoyée', async () => {
      const {callbacks, fallback, showSurface} = await mountResuming(
        jest.fn(() => false),
      );
      act(() => callbacks.onMetadata(6720));
      showSurface();
      act(() => callbacks.onFirstFrame());
      act(() => callbacks.onTime(0));
      act(() => callbacks.onTime(4));
      act(() => callbacks.onTime(9));
      expect(fallback).toHaveBeenCalledTimes(1);
      expect(mockTimelineSync).toHaveBeenLastCalledWith('playing', 9000);
    });
  });

  it('pendant le redémarrage d’un saut, ni écran noir ni grand indicateur : fond, barre, heure cible et petit indicateur', async () => {
    (usePlayback as jest.Mock).mockReturnValue({
      status: 'loading',
      resume: {
        item: {
          ratingKey: '900',
          duration: 6720000,
          art: '/library/metadata/900/art/1',
          thumb: null,
          media: [],
        },
        positionMs: 2492000,
      },
    });
    await mount();
    await act(async () => {});
    expect(screen.getByTestId('seek-transition')).toBeTruthy();
    expect(screen.getByTestId('scrub-time')).toHaveTextContent('41:32');
    expect(screen.getByTestId('seek-spinner')).toBeTruthy();
    expect(screen.queryByTestId('scrub-overlay')).toBeTruthy();
  });

  it('le premier chargement garde le grand indicateur, sans écran de saut', async () => {
    (usePlayback as jest.Mock).mockReturnValue({status: 'loading'});
    await mount();
    await act(async () => {});
    expect(screen.queryByTestId('seek-transition')).toBeNull();
  });

  it('en direct, un saut honoré par le lecteur ne bascule pas', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Right);
    elapse(700);
    act(() => callbacks.onTime(2482.5));
    elapse(2500);
    act(() => callbacks.onTime(2485));
    expect(fallback).not.toHaveBeenCalled();
  });

  it('en direct, un saut honoré tardivement, avant la fin de la fenêtre, ne bascule pas', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Right);
    elapse(700);
    act(() => callbacks.onTime(2473));
    elapse(3000);
    act(() => callbacks.onTime(2483));
    elapse(5000);
    act(() => callbacks.onTime(2488));
    expect(fallback).not.toHaveBeenCalled();
  });

  const playOn = (
    callbacks: {onTime: (s: number) => void},
    from: number,
    steps: number,
  ) => {
    for (let i = 1; i <= steps; i += 1) {
      elapse(500);
      act(() => callbacks.onTime(from + i * 0.5));
    }
  };

  it('en direct, un appui court Droite ignoré, la lecture continuant depuis l’ancienne position, bascule sur le remux', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Right);
    elapse(700);
    act(() => callbacks.onTime(2472.5));
    playOn(callbacks, 2472.5, 9);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(2482000, 'seek');
  });

  it('en direct, deux appuis courts Droite ignorés (+20 s) basculent sur le remux', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Right);
    tap(SupportedKeys.Right);
    elapse(700);
    act(() => callbacks.onTime(2472.5));
    playOn(callbacks, 2472.5, 9);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(2492000, 'seek');
  });

  it('en direct, un appui court Gauche ignoré bascule sur le remux', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Left);
    elapse(700);
    act(() => callbacks.onTime(2472.5));
    playOn(callbacks, 2472.5, 9);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(2462000, 'seek');
  });

  it('en direct, un appui court Droite honoré tardivement (+10 s) ne bascule pas', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountIgnoringSeek(fallback);
    tap(SupportedKeys.Right);
    elapse(700);
    act(() => callbacks.onTime(2472.5));
    playOn(callbacks, 2472.5, 6);
    act(() => callbacks.onTime(2483));
    playOn(callbacks, 2483, 10);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('des appuis courts s’accumulent et ne sautent qu’une fois, 700 ms après le dernier', async () => {
    const {seek} = await mountDirect();
    tap(SupportedKeys.Right);
    elapse(300);
    tap(SupportedKeys.Right);
    elapse(300);
    tap(SupportedKeys.Right);
    expect(screen.getByTestId('scrub-time')).toHaveTextContent('41:42');
    elapse(699);
    expect(seek).not.toHaveBeenCalled();
    elapse(1);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenCalledWith(2502);
    expect(screen.queryByTestId('scrub-overlay')).toBeNull();
  });

  it('commandes affichées : Droite dans la rangée déplace le focus sans défiler, Haut ramène à la barre où Droite défile', async () => {
    configureRemoteControl();
    const {seek} = await mountDirect();
    tap(SupportedKeys.Down);
    await act(async () => {});
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
    tap(SupportedKeys.Down);
    await act(async () => {});
    expect(screen.queryByTestId('seek-bar-thumb')).toBeNull();
    tap(SupportedKeys.Right);
    elapse(700);
    expect(screen.queryByTestId('scrub-overlay')).toBeNull();
    expect(seek).not.toHaveBeenCalled();
    tap(SupportedKeys.Up);
    tap(SupportedKeys.Right);
    expect(screen.getByTestId('scrub-overlay')).toBeTruthy();
    elapse(700);
    expect(seek).toHaveBeenCalledTimes(1);
  });

  it('commandes affichées : Droite sur la barre défile, commandes masquées elle défile aussi', async () => {
    configureRemoteControl();
    const {seek} = await mountDirect();
    tap(SupportedKeys.Up);
    await act(async () => {});
    expect(screen.getByTestId('seek-bar-thumb')).toBeTruthy();
    tap(SupportedKeys.Right);
    elapse(700);
    expect(seek).toHaveBeenCalledTimes(1);
    elapse(HIDE_CONTROLS_MS + motion.player.fadeOutMs);
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    tap(SupportedKeys.Right);
    elapse(700);
    expect(seek).toHaveBeenCalledTimes(2);
  });

  it('Gauche recule du même pas', async () => {
    const {seek} = await mountDirect();
    tap(SupportedKeys.Left);
    tap(SupportedKeys.Left);
    elapse(700);
    expect(seek).toHaveBeenCalledWith(2452);
  });

  it('sans keyUp ni répétition, une flèche ne fait qu’un saut de 10 s', async () => {
    const {seek} = await mountDirect();
    keyDown(SupportedKeys.Right);
    elapse(10000);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenCalledWith(2482);
    expect(screen.queryByTestId('scrub-overlay')).toBeNull();
  });

  it('livraison Vega : appui, repeats dont le premier à 250 ms, relâchement : le défilement garde tous les repeats et saute une fois', async () => {
    const {seek} = await mountDirect();
    hw('right', 0);
    elapse(250);
    hw('right', 0);
    elapse(200);
    hw('right', 0);
    elapse(200);
    hw('right', 0);
    expect(screen.getByTestId('scrub-overlay')).toBeTruthy();
    expect(seek).not.toHaveBeenCalled();
    hw('right', 1);
    expect(seek).toHaveBeenCalledTimes(1);
    elapse(5000);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('scrub-overlay')).toBeNull();
  });

  it('un appui long défile sans sauter, puis saute une seule fois au relâchement', async () => {
    const {seek} = await mountDirect();
    keyUp(SupportedKeys.Up);
    keyDown(SupportedKeys.Right);
    elapse(400);
    expect(screen.getByTestId('scrub-time')).toHaveTextContent('41:22');
    elapse(2000);
    expect(seek).not.toHaveBeenCalled();
    keyUp(SupportedKeys.Right);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenCalledWith(2472 + 10 * 10 + 30 * 1);
    elapse(5000);
    expect(seek).toHaveBeenCalledTimes(1);
  });

  it('un appui long où le système répète la touche défile et se termine au silence', async () => {
    const {seek} = await mountDirect();
    keyDown(SupportedKeys.Right);
    elapse(250);
    keyDown(SupportedKeys.Right);
    elapse(100);
    keyDown(SupportedKeys.Right);
    expect(seek).not.toHaveBeenCalled();
    elapse(499);
    expect(seek).not.toHaveBeenCalled();
    elapse(1);
    expect(seek).toHaveBeenCalledTimes(1);
  });

  it('en remux, un appui long relance le flux une seule fois, tout de suite au relâchement', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    act(() => callbacks.onFirstFrame());
    keyUp(SupportedKeys.Up);
    keyDown(SupportedKeys.Right);
    elapse(400 + 5000);
    expect(restartAt).not.toHaveBeenCalled();
    keyUp(SupportedKeys.Right);
    expect(restartAt).toHaveBeenCalledTimes(1);
    expect(restartAt).toHaveBeenCalledWith(
      2472000 + 10 * 10000 + 30 * 15000 + 60 * 1000,
    );
  });

  it('en remux, des appuis courts relancent le flux une seule fois, sans attendre deux fois', async () => {
    const restartAt = jest.fn();
    const callbacks = await mountReady({mode: 'directStream', restartAt});
    act(() => callbacks.onMetadata(60));
    tap(SupportedKeys.Right);
    tap(SupportedKeys.Right);
    elapse(699);
    expect(restartAt).not.toHaveBeenCalled();
    elapse(1);
    expect(restartAt).toHaveBeenCalledTimes(1);
    expect(restartAt).toHaveBeenCalledWith(2492000);
  });

  it('Retour annule le défilement en cours : aucun saut', async () => {
    const {seek} = await mountDirect();
    tap(SupportedKeys.Right);
    tap(SupportedKeys.Right);
    act(() => RemoteControlManager.emitKeyDown(SupportedKeys.Back));
    expect(screen.queryByTestId('scrub-overlay')).toBeNull();
    elapse(5000);
    expect(seek).not.toHaveBeenCalled();
  });

  it('le défilement est borné à la durée', async () => {
    const {seek, callbacks} = await mountDirect();
    act(() => callbacks.onFirstFrame());
    keyUp(SupportedKeys.Up);
    keyDown(SupportedKeys.Right);
    for (let i = 0; i < 100; i++) {
      elapse(400);
      keyDown(SupportedKeys.Right);
    }
    keyUp(SupportedKeys.Right);
    expect(seek).toHaveBeenCalledWith(6720);
  });

  it('propose le repli quand le lecteur refuse le fichier, et ne montre pas d’erreur s’il est accepté', async () => {
    const fallback = jest.fn(() => true);
    const callbacks = await mountReady({fallback});
    act(() => callbacks.onError({code: 4, message: 'format'}));
    expect(fallback).toHaveBeenCalledWith(2472000, 'device');
    expect(screen.queryByText('La clé a refusé ce fichier')).toBeNull();
  });

  it('montre l’erreur quand il n’y a plus de repli', async () => {
    const callbacks = await mountReady();
    act(() => callbacks.onError({code: 4, message: 'format'}));
    expect(await screen.findByText('La clé a refusé ce fichier')).toBeTruthy();
  });

  describe('reprise en cours de lecture', () => {
    const start = (callbacks: {
      onMetadata: (s: number) => void;
      onFirstFrame: () => void;
      onTime: (s: number) => void;
    }) => {
      act(() => callbacks.onMetadata(60));
      act(() => callbacks.onFirstFrame());
    };

    it('une erreur après la première image relance le même flux à la position courante, sans repli', async () => {
      const recover = jest.fn(() => true);
      const fallback = jest.fn(() => true);
      const callbacks = await mountReady({
        mode: 'directStream',
        recover,
        fallback,
      });
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onError({code: 2, message: 'réseau'}));
      expect(recover).toHaveBeenCalledWith(2484000, 'device', 0);
      expect(fallback).not.toHaveBeenCalled();
      expect(mockTimelineSync).not.toHaveBeenCalledWith(
        'stopped',
        expect.anything(),
      );
    });

    it('une erreur avant la première image passe directement au repli', async () => {
      const recover = jest.fn(() => true);
      const fallback = jest.fn(() => true);
      const callbacks = await mountReady({recover, fallback});
      act(() => callbacks.onError({code: 4, message: 'format'}));
      expect(recover).not.toHaveBeenCalled();
      expect(fallback).toHaveBeenCalledWith(2472000, 'device');
    });

    it('quand la reprise est épuisée, retombe sur le repli puis sur l’erreur', async () => {
      const fallback = jest.fn(() => false);
      const callbacks = await mountReady({
        recover: jest.fn(() => false),
        fallback,
      });
      start(callbacks);
      act(() => callbacks.onError({code: 2, message: 'réseau'}));
      expect(fallback).toHaveBeenCalledWith(2472000, 'device');
      expect(
        await screen.findByText('La clé a refusé ce fichier'),
      ).toBeTruthy();
    });

    it('un flux qui se termine loin de la fin est relancé, pas compté comme vu', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onEnded());
      expect(recover).toHaveBeenCalledWith(2484000, 'device', 0);
      expect(mockTimelineSync).not.toHaveBeenCalledWith(
        'stopped',
        expect.anything(),
      );
    });

    it('une erreur puis la fin du flux ne relancent qu’une seule reprise', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onError({code: 2, message: 'réseau'}));
      act(() => callbacks.onEnded());
      expect(recover).toHaveBeenCalledTimes(1);
    });

    it('la reprise reçoit le temps lu réellement, un saut de position ne compte pas', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onTime(30));
      act(() => callbacks.onTime(31));
      act(() => callbacks.onTime(32));
      act(() => callbacks.onError({code: 2, message: 'réseau'}));
      expect(recover).toHaveBeenCalledWith(2504000, 'device', 2);
    });

    it('un flux qui se termine à la fin du film marque la fin et revient', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onTime(6720 - 2472 - 2));
      act(() => callbacks.onEnded());
      expect(recover).not.toHaveBeenCalled();
      expect(mockTimelineSync).toHaveBeenCalledWith('stopped', 6720000);
    });

    it('une attente de plus de 15 s sans image relance le flux', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onBuffering(true));
      elapse(STALL_TIMEOUT_MS - 1);
      expect(recover).not.toHaveBeenCalled();
      elapse(1);
      expect(recover).toHaveBeenCalledWith(2484000, 'device', 0);
    });

    it('une lecture bloquée descend d’abord en qualité, sans reprise au même palier', async () => {
      const recover = jest.fn(() => true);
      const degrade = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'transcode', recover, degrade});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onBuffering(true));
      elapse(STALL_TIMEOUT_MS);
      expect(degrade).toHaveBeenCalledWith(2484000, 'lecture bloquée');
      expect(recover).not.toHaveBeenCalled();
    });

    it('sans palier en dessous, une lecture bloquée retombe sur la reprise', async () => {
      const recover = jest.fn(() => true);
      const degrade = jest.fn(() => false);
      const callbacks = await mountReady({mode: 'transcode', recover, degrade});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onBuffering(true));
      elapse(STALL_TIMEOUT_MS);
      expect(degrade).toHaveBeenCalledTimes(1);
      expect(recover).toHaveBeenCalledTimes(1);
    });

    it('un flux coupé avant la fin ne baisse pas la qualité et passe par la reprise', async () => {
      const recover = jest.fn(() => true);
      const degrade = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'transcode', recover, degrade});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onEnded());
      expect(degrade).not.toHaveBeenCalled();
      expect(recover).toHaveBeenCalledTimes(1);
    });

    it('une erreur réseau ordinaire ne baisse pas la qualité', async () => {
      const recover = jest.fn(() => true);
      const degrade = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'transcode', recover, degrade});
      start(callbacks);
      act(() => callbacks.onTime(12));
      act(() => callbacks.onError({code: 2, message: 'réseau'}));
      expect(degrade).not.toHaveBeenCalled();
      expect(recover).toHaveBeenCalledTimes(1);
    });

    it('une image qui revient à temps annule l’attente', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onBuffering(true));
      elapse(STALL_TIMEOUT_MS - 1000);
      act(() => callbacks.onBuffering(false));
      elapse(STALL_TIMEOUT_MS * 2);
      expect(recover).not.toHaveBeenCalled();
    });

    it('la pause n’est pas une attente', async () => {
      const recover = jest.fn(() => true);
      const callbacks = await mountReady({mode: 'directStream', recover});
      start(callbacks);
      act(() => callbacks.onBuffering(true));
      act(() => callbacks.onPlayingChange(false));
      elapse(STALL_TIMEOUT_MS * 2);
      expect(recover).not.toHaveBeenCalled();
    });
  });

  it('arrête la session de transcodage à la sortie, une seule fois', async () => {
    const stop = jest.fn();
    await mountReady({mode: 'transcode', stop});
    expect(keyDownThenRelease()).toBe(true);
    act(() => {
      jest.advanceTimersByTime(EXIT_DELAY_MS * 3);
    });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  describe('Passer le générique', () => {
    const INTRO = {type: 'intro', startMs: 2400000, endMs: 2500000};
    const CREDITS = {type: 'credits', startMs: 2400000, endMs: 2500000};
    const FINAL = {type: 'credits', startMs: 6700000, endMs: 6720000};
    const upNext = {
      ratingKey: '901',
      type: 'episode',
      title: 'Titre suivant',
      index: 5,
      thumb: null,
      media: [],
    };

    const withMarkers = (
      markers: unknown[],
      {itemType = 'episode', ...extra}: Record<string, unknown> = {},
    ) => ({
      item: {
        ratingKey: '900',
        type: itemType,
        duration: 6720000,
        media: [],
        markers,
      },
      ...extra,
    });

    const mountSkip = async (
      markers: unknown[],
      extra: Record<string, unknown> = {},
      next: unknown = null,
    ) => {
      configureRemoteControl();
      (useNextEpisode as jest.Mock).mockReturnValue(next);
      const seek = jest.fn();
      const pause = jest.fn();
      const play = jest.fn();
      (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
        ...handlers,
        stage: 'initialisation',
        isPaused: () => false,
        seek,
        pause,
        play,
      }));
      const callbacks = await mountReady(withMarkers(markers, extra));
      act(() => callbacks.onMetadata(6720));
      act(() => callbacks.onFirstFrame());
      return {callbacks, seek, pause, play};
    };

    const mountFilm = (
      markers: unknown[],
      extra: Record<string, unknown> = {},
    ) => mountSkip(markers, {...extra, itemType: 'movie'});

    const skipButton = () => screen.queryByTestId('skip-button');

    it('épisode : l’introduction passe seule après 5 s, par le chemin du saut', async () => {
      const {seek} = await mountSkip([INTRO]);
      expect(screen.getByText('Générique passé dans 5 s')).toBeTruthy();
      elapse(4000);
      expect(seek).not.toHaveBeenCalled();
      elapse(1000);
      expect(seek).toHaveBeenCalledWith(2500);
    });

    it('dernier épisode : le générique passe seul aussi', async () => {
      const {seek} = await mountSkip([CREDITS], {}, null);
      elapse(5000);
      expect(seek).toHaveBeenCalledWith(2500);
    });

    it('en lecture directe, OK saute à endTimeOffset par le chemin du saut, sans pause', async () => {
      const {seek, pause, play} = await mountFilm([INTRO]);
      expect(skipButton()).toBeTruthy();
      expect(screen.getByText('Générique · encore 28 s')).toBeTruthy();
      keyDown(SupportedKeys.Enter);
      expect(seek).toHaveBeenCalledTimes(1);
      expect(seek).toHaveBeenCalledWith(2500);
      expect(pause).not.toHaveBeenCalled();
      expect(play).not.toHaveBeenCalled();
      expect(readyBase.restartAt).not.toHaveBeenCalled();
      expect(skipButton()).toBeNull();
    });

    it('en remux, OK relance le flux tout de suite à endTimeOffset', async () => {
      const restartAt = jest.fn();
      await mountSkip([INTRO], {mode: 'directStream', restartAt});
      keyDown(SupportedKeys.Enter);
      expect(restartAt).toHaveBeenCalledTimes(1);
      expect(restartAt).toHaveBeenCalledWith(2500000);
    });

    it('en transcodage, OK relance le flux tout de suite à endTimeOffset', async () => {
      const restartAt = jest.fn();
      await mountSkip([INTRO], {mode: 'transcode', restartAt});
      keyDown(SupportedKeys.Enter);
      expect(restartAt).toHaveBeenCalledWith(2500000);
    });

    it('le bouton a le focus dès qu’il apparaît', async () => {
      await mountSkip([INTRO]);
      const node = screen.getByTestId('skip-button');
      expect(node.props.accessibilityState).toEqual(
        expect.objectContaining({selected: true}),
      );
    });

    it('Gauche et Droite défilent encore pendant que le bouton est affiché', async () => {
      const {seek} = await mountSkip([INTRO]);
      tap(SupportedKeys.Right);
      tap(SupportedKeys.Right);
      expect(screen.getByTestId('scrub-time')).toHaveTextContent('41:32');
      expect(skipButton()).toBeTruthy();
      elapse(700);
      expect(seek).toHaveBeenCalledTimes(1);
      expect(seek).toHaveBeenCalledWith(2492);
    });

    it('les commandes du lecteur restent cachées tant que le bouton est là', async () => {
      await mountSkip([INTRO]);
      tap(SupportedKeys.Left);
      expect(screen.queryByTestId('video-overlay')).toBeNull();
    });

    it('sans marqueur, ou hors de la fenêtre, aucun bouton', async () => {
      await mountSkip([]);
      expect(skipButton()).toBeNull();
      screen.unmount();
      await mountSkip([{type: 'intro', startMs: 100000, endMs: 150000}]);
      expect(skipButton()).toBeNull();
    });

    it('le bouton disparaît après 5 s sans appui, puis une flèche le montre et défile aussi', async () => {
      const {seek} = await mountFilm([INTRO]);
      elapse(5000);
      elapse(300);
      expect(skipButton()).toBeNull();
      tap(SupportedKeys.Right);
      expect(skipButton()).toBeTruthy();
      elapse(700);
      expect(seek).toHaveBeenCalledWith(2482);
    });

    it('OK sur le bouton caché ne fait que le montrer', async () => {
      const {seek, pause} = await mountFilm([INTRO]);
      elapse(5000);
      elapse(300);
      expect(skipButton()).toBeNull();
      tap(SupportedKeys.Enter);
      expect(skipButton()).toBeTruthy();
      elapse(1000);
      expect(seek).not.toHaveBeenCalled();
      expect(pause).not.toHaveBeenCalled();
    });

    it('Haut et Bas font venir les commandes du lecteur dans la fenêtre', async () => {
      await mountSkip([INTRO]);
      tap(SupportedKeys.Up);
      elapse(300);
      expect(skipButton()).toBeNull();
      expect(screen.getByTestId('video-overlay')).toBeTruthy();
    });

    it('en remux, le décompte annulé reste annulé après le saut qui relance le flux', async () => {
      const restartAt = jest.fn();
      await mountSkip([CREDITS], {mode: 'directStream', restartAt}, upNext);
      expect(screen.getByText('Épisode suivant · dans 10 s')).toBeTruthy();
      tap(SupportedKeys.Right);
      expect(screen.queryByText(/dans/)).toBeNull();
      elapse(700);
      expect(restartAt).toHaveBeenCalledTimes(1);
      (usePlayback as jest.Mock).mockReturnValue({
        ...readyBase,
        status: 'loading',
      });
      await act(async () => {});
      (usePlayback as jest.Mock).mockReturnValue({
        ...readyBase,
        mode: 'directStream',
        restartAt,
        status: 'ready',
        item: {
          ratingKey: '900',
          type: 'episode',
          duration: 6720000,
          media: [],
          markers: [CREDITS],
        },
        url: 'https://h:32400/video/:/transcode/universal/start.mkv?X-Plex-Token=t2',
        facts: {
          container: 'mkv',
          video: 'h264',
          audio: 'eac3',
          bitrateKbps: 8000,
          resolution: '1080',
        },
        startMs: 2482000,
      });
      await act(async () => {});
      const calls = (VideoHandler as unknown as jest.Mock).mock.calls;
      const fresh = calls[calls.length - 1][2];
      act(() => fresh.onMetadata(6720));
      act(() => fresh.onFirstFrame());
      expect(screen.queryByText(/dans/)).toBeNull();
      elapse(30000);
      expect(skipButton()).toBeTruthy();
    });

    it('Retour cache le bouton sans quitter, le deuxième Retour quitte', async () => {
      await mountSkip([INTRO]);
      expect(pressBack()).toBe(true);
      elapse(EXIT_DELAY_MS * 3);
      expect(handlers.release).not.toHaveBeenCalled();
      expect(skipButton()).toBeNull();
      expect(pressBack()).toBe(true);
      elapse(EXIT_DELAY_MS * 3);
      expect(handlers.release).toHaveBeenCalledTimes(1);
    });

    it('générique de fin avec suite : décompte de 10 s, puis l’épisode suivant remplace le lecteur', async () => {
      await mountSkip([CREDITS], {}, upNext);
      expect(screen.getByText('Épisode suivant · dans 10 s')).toBeTruthy();
      elapse(3000);
      expect(screen.getByText('Épisode suivant · dans 7 s')).toBeTruthy();
      elapse(6999);
      expect(handlers.release).not.toHaveBeenCalled();
      elapse(1);
      expect(handlers.release).toHaveBeenCalledTimes(1);
      await act(async () => {});
      expect(usePlayback).toHaveBeenLastCalledWith('901', 0);
    });

    it('OK sur Épisode suivant le lance tout de suite, sans pause', async () => {
      const {pause, play} = await mountSkip([CREDITS], {}, upNext);
      keyDown(SupportedKeys.Enter);
      expect(handlers.release).toHaveBeenCalledTimes(1);
      await act(async () => {});
      expect(usePlayback).toHaveBeenLastCalledWith('901', 0);
      expect(pause).not.toHaveBeenCalled();
      expect(play).not.toHaveBeenCalled();
    });

    it('Haut annule le décompte et rien ne démarre : ni sortie, ni changement de route', async () => {
      await mountSkip([CREDITS], {}, upNext);
      (usePlayback as jest.Mock).mockClear();
      tap(SupportedKeys.Up);
      elapse(300);
      expect(screen.queryByText(/dans/)).toBeNull();
      expect(screen.getByTestId('video-overlay')).toBeTruthy();
      elapse(30000);
      expect(handlers.release).not.toHaveBeenCalled();
      expect(usePlayback).not.toHaveBeenCalledWith('901', 0);
      expect(
        screen.queryByText('racine', {includeHiddenElements: false}),
      ).toBeNull();
    });

    it('commandes : Épisode suivant sous les autres boutons, même sans générique, et OK le lance', async () => {
      await mountSkip([], {}, upNext);
      (usePlayback as jest.Mock).mockClear();
      elapse(10000);
      expect(screen.queryByTestId('video-overlay')).toBeNull();
      tap(SupportedKeys.Up);
      elapse(300);
      expect(screen.getByTestId('player-next')).toBeTruthy();
      tap(SupportedKeys.Down);
      tap(SupportedKeys.Right);
      tap(SupportedKeys.Enter);
      await act(async () => {});
      expect(handlers.release).toHaveBeenCalledTimes(1);
      expect(usePlayback).toHaveBeenCalledWith('901', 0);
    });

    it('commandes : sans épisode suivant, pas de bouton Épisode suivant', async () => {
      await mountSkip([], {});
      tap(SupportedKeys.Up);
      elapse(300);
      expect(screen.getByTestId('video-overlay')).toBeTruthy();
      expect(screen.queryByTestId('player-next')).toBeNull();
    });

    it('Droite annule le décompte : le bouton reste, rien ne démarre', async () => {
      await mountSkip([CREDITS], {}, upNext);
      (usePlayback as jest.Mock).mockClear();
      tap(SupportedKeys.Right);
      expect(screen.queryByText(/dans/)).toBeNull();
      expect(skipButton()).toBeTruthy();
      elapse(30000);
      expect(handlers.release).not.toHaveBeenCalled();
      expect(usePlayback).not.toHaveBeenCalledWith('901', 0);
      expect(
        screen.queryByText('racine', {includeHiddenElements: false}),
      ).toBeNull();
    });

    it('Retour annule le décompte avant tout', async () => {
      await mountSkip([CREDITS], {}, upNext);
      (usePlayback as jest.Mock).mockClear();
      elapse(2000);
      expect(pressBack()).toBe(true);
      elapse(30000);
      expect(handlers.release).not.toHaveBeenCalled();
      expect(usePlayback).not.toHaveBeenCalledWith('901', 0);
      expect(
        screen.queryByText('racine', {includeHiddenElements: false}),
      ).toBeNull();
      expect(skipButton()).toBeNull();
    });

    it('fin du flux pendant le décompte : l’épisode suivant démarre au lieu de revenir', async () => {
      const {callbacks} = await mountSkip([CREDITS], {}, upNext);
      act(() => callbacks.onEnded());
      expect(handlers.release).toHaveBeenCalledTimes(1);
      await act(async () => {});
      expect(usePlayback).toHaveBeenLastCalledWith('901', 0);
    });

    it('film : Passer le générique, pas de décompte', async () => {
      const {seek} = await mountFilm([CREDITS]);
      expect(
        screen.getByRole('button', {name: 'Passer le générique'}),
      ).toBeTruthy();
      expect(screen.queryByText(/dans/)).toBeNull();
      elapse(30000);
      expect(handlers.release).not.toHaveBeenCalled();
      keyDown(SupportedKeys.Enter);
      expect(seek).toHaveBeenCalledWith(2500);
    });

    it('générique de fin collé à la durée : OK arrête la lecture et revient', async () => {
      const {seek} = await mountSkip([FINAL], {startMs: 6705000}, null);
      keyDown(SupportedKeys.Enter);
      expect(seek).not.toHaveBeenCalled();
      expect(mockTimelineSync).toHaveBeenCalledWith('stopped', 6720000);
      elapse(EXIT_DELAY_MS * 3);
      expect(handlers.release).toHaveBeenCalledTimes(1);
      expect(await screen.findByText('racine')).toBeTruthy();
    });

    it('en remux, la position reprend au décalage du flux : pas de bouton fantôme à 0', async () => {
      await mountSkip([{type: 'intro', startMs: 0, endMs: 30000}], {
        mode: 'directStream',
        startMs: 600000,
      });
      expect(skipButton()).toBeNull();
    });
  });

  describe('Audio et sous-titres', () => {
    const audio = (id: number, extra: Record<string, unknown> = {}) => ({
      id,
      kind: 'audio',
      language: null,
      languageCode: null,
      title: null,
      displayTitle: `Audio ${id}`,
      codec: 'aac',
      channels: 2,
      forced: false,
      hearingImpaired: false,
      isDefault: false,
      selected: false,
      key: null,
      format: null,
      delivery: null,
      ...extra,
    });
    const subtitle = (id: number, delivery: string, extra = {}) => ({
      ...audio(id, {kind: 'subtitle', displayTitle: `Sous ${id}`, delivery}),
      ...extra,
    });
    const TRACKS = {
      partId: 23,
      audio: [audio(198, {selected: true}), audio(199)],
      subtitles: [
        subtitle(201, 'burn'),
        subtitle(202, 'text', {
          key: '/library/streams/83232',
          languageCode: 'fra',
        }),
      ],
      audioId: 198,
      subtitleId: null,
    };

    const setup = async (
      extra: Record<string, unknown> = {},
      handlerExtra: Record<string, unknown> = {},
    ) => {
      configureRemoteControl();
      const applyTracks = jest.fn(() => true);
      const selectStreams = jest.fn(() => Promise.resolve());
      mockPlexApi.current = {
        target: {uri: 'https://h:32400', token: 'tok'},
        selectStreams,
      };
      const setAudioTrack = jest.fn(() => true);
      const showSubtitles = jest.fn(() => true);
      const hideSubtitles = jest.fn();
      const seek = jest.fn();
      (VideoHandler as unknown as jest.Mock).mockImplementation(() => ({
        ...handlers,
        stage: 'initialisation',
        isPaused: () => false,
        seek,
        setAudioTrack,
        showSubtitles,
        hideSubtitles,
        audioTrackCount: () => 2,
        ...handlerExtra,
      }));
      (usePlayback as jest.Mock).mockReturnValue({
        ...readyBase,
        status: 'ready',
        item: {ratingKey: '900', duration: 6720000, media: []},
        url: 'https://h:32400/library/parts/1/f.mp4?X-Plex-Token=t',
        facts: {
          container: 'mp4',
          video: 'h264',
          audio: 'aac',
          bitrateKbps: 8000,
          resolution: '1080',
        },
        mode: 'direct',
        tracks: TRACKS,
        applyTracks,
        ...extra,
      });
      await mount();
      await act(async () => {});
      const calls = (VideoHandler as unknown as jest.Mock).mock.calls;
      const callbacks = calls[calls.length - 1][2];
      act(() => callbacks.onMetadata(6720));
      act(() => callbacks.onFirstFrame());
      return {
        applyTracks,
        selectStreams,
        setAudioTrack,
        showSubtitles,
        hideSubtitles,
        seek,
      };
    };

    const openSheet = async () => {
      expect(screen.getByTestId('player-tracks')).toBeTruthy();
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Enter);
      await act(async () => {});
      expect(screen.getByTestId('tracks-sheet')).toBeTruthy();
    };

    afterEach(() => {
      mockPlexApi.current = null;
      delete (globalThis as {fetch?: unknown}).fetch;
    });

    it('sans piste dans le fichier, aucune entrée dans les commandes', async () => {
      await setup({tracks: null});
      expect(screen.queryByTestId('player-tracks')).toBeNull();
    });

    it('l’entrée est dans les commandes et ouvre la feuille sans quitter la lecture', async () => {
      await setup();
      await openSheet();
      expect(
        screen.getByText('Audio et sous-titres', {
          selector: undefined,
        } as never),
      ).toBeTruthy();
      expect(screen.queryByTestId('video-overlay')).toBeNull();
      expect(handlers.release).not.toHaveBeenCalled();
    });

    it('Retour ferme la feuille d’abord, le second Retour quitte', async () => {
      await setup();
      await openSheet();
      expect(keyDownThenRelease()).toBe(true);
      elapse(EXIT_DELAY_MS * 3);
      expect(screen.queryByTestId('tracks-sheet')).toBeNull();
      expect(handlers.release).not.toHaveBeenCalled();
      expect(keyDownThenRelease()).toBe(true);
      elapse(EXIT_DELAY_MS * 3);
      expect(handlers.release).toHaveBeenCalledTimes(1);
    });

    it('les flèches de la feuille ne défilent pas la vidéo', async () => {
      const {seek} = await setup();
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyUp(SupportedKeys.Right);
      keyDown(SupportedKeys.Left);
      keyUp(SupportedKeys.Left);
      elapse(2000);
      expect(seek).not.toHaveBeenCalled();
    });

    it('audio en lecture directe : bascule dans le lecteur et garde le choix sur Plex', async () => {
      const {setAudioTrack, applyTracks, selectStreams} = await setup();
      await openSheet();
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      expect(setAudioTrack).toHaveBeenCalledWith(1);
      expect(applyTracks).not.toHaveBeenCalled();
      expect(selectStreams).toHaveBeenCalledWith({
        partId: 23,
        audioStreamID: 199,
      });
      expect(
        screen.getByTestId('tracks-audio-199').props.accessibilityState,
      ).toEqual({selected: true});
    });

    it('audio sans effet dans le lecteur : repli sur le flux du serveur', async () => {
      const {applyTracks} = await setup(
        {},
        {setAudioTrack: jest.fn(() => false)},
      );
      await openSheet();
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      expect(applyTracks).toHaveBeenCalledWith(
        {
          audioStreamID: 199,
          subtitleStreamID: 0,
          serverAudio: true,
        },
        2472000,
      );
    });

    it('audio en flux serveur : relance du flux avec la piste choisie', async () => {
      const {applyTracks, setAudioTrack} = await setup({mode: 'directStream'});
      await openSheet();
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      expect(setAudioTrack).not.toHaveBeenCalled();
      expect(applyTracks).toHaveBeenCalledWith(
        {audioStreamID: 199, subtitleStreamID: 0},
        2472000,
      );
    });

    it('sous-titre image : relance en transcodage avec incrustation', async () => {
      const {applyTracks, selectStreams} = await setup();
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      expect(applyTracks).toHaveBeenCalledWith(
        {audioStreamID: 198, subtitleStreamID: 201, burnSubtitle: true},
        2472000,
      );
      expect(selectStreams).toHaveBeenCalledWith({
        partId: 23,
        subtitleStreamID: 201,
      });
    });

    it('relance refusée : le choix revient et rien n’est gardé sur Plex', async () => {
      const {selectStreams} = await setup({applyTracks: jest.fn(() => false)});
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      expect(selectStreams).not.toHaveBeenCalled();
      expect(
        screen.getByTestId('tracks-subtitle-none').props.accessibilityState,
      ).toEqual({selected: true});
    });

    it('sous-titre texte : téléchargé, lu par nous et montré sans relance', async () => {
      const srt = '1\n00:00:01,000 --> 00:00:02,000\nBonjour\n';
      const fetchMock = jest.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve(srt),
        }),
      );
      (globalThis as {fetch?: unknown}).fetch = fetchMock;
      const {showSubtitles, applyTracks, selectStreams} = await setup();
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      await act(async () => {});
      expect(fetchMock).toHaveBeenCalledWith(
        'https://h:32400/library/streams/83232?encoding=utf-8&X-Plex-Token=tok',
        undefined,
      );
      expect(showSubtitles).toHaveBeenCalledWith(
        [{startMs: 1000, endMs: 2000, text: 'Bonjour'}],
        'Sous 202',
        'fra',
      );
      expect(applyTracks).not.toHaveBeenCalled();
      expect(selectStreams).toHaveBeenCalledWith({
        partId: 23,
        subtitleStreamID: 202,
      });
    });

    it('sous-titre texte en flux serveur : repères recalés sur le début du flux', async () => {
      const srt = '1\n00:41:13,000 --> 00:41:15,000\nSuite\n';
      (globalThis as {fetch?: unknown}).fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve(srt),
        }),
      );
      const {showSubtitles} = await setup({mode: 'directStream'});
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Down);
      keyDown(SupportedKeys.Enter);
      await act(async () => {});
      expect(showSubtitles).toHaveBeenCalledWith(
        [{startMs: 1000, endMs: 3000, text: 'Suite'}],
        'Sous 202',
        'fra',
      );
    });

    it('Aucun retire le sous-titre texte', async () => {
      (globalThis as {fetch?: unknown}).fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve('1\n00:00:01,000 --> 00:00:02,000\nA\n'),
        }),
      );
      const {hideSubtitles, applyTracks} = await setup({
        tracks: {...TRACKS, subtitleId: 202},
      });
      await openSheet();
      keyDown(SupportedKeys.Right);
      keyDown(SupportedKeys.Enter);
      expect(hideSubtitles).toHaveBeenCalled();
      expect(applyTracks).not.toHaveBeenCalled();
    });

    it('sous-titre texte gardé par Plex : montré dès la première image', async () => {
      (globalThis as {fetch?: unknown}).fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve('1\n00:00:01,000 --> 00:00:02,000\nA\n'),
        }),
      );
      const {showSubtitles} = await setup({
        tracks: {...TRACKS, subtitleId: 202},
      });
      await act(async () => {});
      expect(showSubtitles).toHaveBeenCalledTimes(1);
    });

    describe('repli en incrustation du sous-titre texte', () => {
      const answer = (body: string, ok = true, status = 200) => {
        const fetchMock = jest.fn(() =>
          Promise.resolve({ok, status, text: () => Promise.resolve(body)}),
        );
        (globalThis as {fetch?: unknown}).fetch = fetchMock;
        return fetchMock;
      };
      const BURNED = {
        audioStreamID: 198,
        subtitleStreamID: 202,
        burnSubtitle: true,
      };

      it('échec du chargement : relance avec incrustation à la position', async () => {
        answer('', false, 404);
        const {applyTracks, showSubtitles} = await setup();
        await openSheet();
        keyDown(SupportedKeys.Right);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Enter);
        await act(async () => {});
        expect(showSubtitles).not.toHaveBeenCalled();
        expect(applyTracks).toHaveBeenCalledTimes(1);
        expect(applyTracks).toHaveBeenCalledWith(BURNED, expect.any(Number));
      });

      it('aucun repère lu : relance avec incrustation', async () => {
        answer('contenu sans repères');
        const {applyTracks} = await setup();
        await openSheet();
        keyDown(SupportedKeys.Right);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Enter);
        await act(async () => {});
        expect(applyTracks).toHaveBeenCalledTimes(1);
        expect(applyTracks).toHaveBeenCalledWith(BURNED, expect.any(Number));
      });

      it('sous-titre déjà choisi par Plex au départ : même repli, une seule relance', async () => {
        const fetchMock = answer('', false, 400);
        const {applyTracks} = await setup({
          tracks: {...TRACKS, subtitleId: 202},
        });
        await act(async () => {});
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(applyTracks).toHaveBeenCalledTimes(1);
        expect(applyTracks).toHaveBeenCalledWith(BURNED, expect.any(Number));
      });

      it('retirer le sous-titre ensuite relance sans incrustation, sans nouvelle tentative', async () => {
        const fetchMock = answer('', false, 404);
        const {applyTracks, hideSubtitles} = await setup({
          tracks: {...TRACKS, subtitleId: 202},
        });
        await act(async () => {});
        expect(applyTracks).toHaveBeenCalledTimes(1);
        await openSheet();
        keyDown(SupportedKeys.Right);
        keyDown(SupportedKeys.Enter);
        await act(async () => {});
        expect(applyTracks).toHaveBeenCalledTimes(2);
        expect(applyTracks).toHaveBeenLastCalledWith(
          {audioStreamID: 198, subtitleStreamID: 0},
          expect.any(Number),
        );
        expect(hideSubtitles).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });

      it('relance déjà en cours : le repli attend, pas de seconde relance', async () => {
        let fail: (reason: unknown) => void = () => {};
        (globalThis as {fetch?: unknown}).fetch = jest.fn(
          () =>
            new Promise((_resolve, reject) => {
              fail = reject;
            }),
        );
        const {applyTracks} = await setup({mode: 'directStream'});
        await openSheet();
        keyDown(SupportedKeys.Right);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Enter);
        keyDown(SupportedKeys.Left);
        keyDown(SupportedKeys.Up);
        keyDown(SupportedKeys.Down);
        keyDown(SupportedKeys.Enter);
        expect(applyTracks).toHaveBeenCalledTimes(1);
        await act(async () => {
          fail(new Error('réseau'));
        });
        expect(applyTracks).toHaveBeenCalledTimes(1);
      });

      it('journalise subtitle-fallback sans l’adresse ni le jeton', async () => {
        const info = jest.spyOn(console, 'info').mockImplementation(() => {});
        answer('', false, 404);
        await setup({tracks: {...TRACKS, subtitleId: 202}});
        await act(async () => {});
        const lines = info.mock.calls.map((call) => String(call[0]));
        const line = lines.find((l) => l.includes('subtitle-fallback'));
        expect(line).toContain('load-failed');
        expect(line).not.toContain('tok');
        info.mockRestore();
      });
    });

    it('audio gardé par Plex autre que le premier : appliqué dès la première image', async () => {
      const {setAudioTrack} = await setup({tracks: {...TRACKS, audioId: 199}});
      expect(setAudioTrack).toHaveBeenCalledWith(1);
    });
  });
});

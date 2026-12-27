import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Animated, Dimensions, Image, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import {
  AccessibilityProvider,
  type SystemAccessibility,
  colors,
  gradientImage,
  type GradientStyle,
  image,
  motion,
  radius,
  configureRemoteControl,
  HelloScreen,
  PlexProvider,
  scaledPixels,
  typeScale,
} from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { DetailView } from '@lucarne/shared-ui/src/screens/DetailScreen';
import { helloWorst } from '@lucarne/shared-ui/src/dev/donnees';
import { HelloView } from '@lucarne/shared-ui/src/screens/HelloScreen';
import { SettingsView } from '@lucarne/shared-ui/src/screens/SettingsScreen';
import { resetPreferencesForTests } from '@lucarne/shared-ui/src/settings/preferences';
import { APP_VERSION } from '@lucarne/shared-ui/src/plex/device';
import { ConnexionView } from '@lucarne/shared-ui/src/screens/ConnexionScreen';
import type { ConnexionState } from '@lucarne/shared-ui/src/plex/useConnexion';
import type { PlexItem, PlexServer } from '@lucarne/plex';
import { useLift } from '@lucarne/shared-ui/src/components/useLift';
import Backdrop from '@lucarne/shared-ui/src/components/Backdrop';
import Material from '@lucarne/shared-ui/src/components/Material';
import VideoOverlay from '@lucarne/shared-ui/src/components/player/VideoOverlay';
import PlayerError from '@lucarne/shared-ui/src/components/player/PlayerError';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

configureRemoteControl();

const press = (key: SupportedKeys) => act(() => RemoteControlManager.emitKeyDown(key));

function buttonOf(label: string) {
  let node = screen.getByText(label).parent;
  while (node && !StyleSheet.flatten(node.props.style)?.backgroundColor) node = node.parent;
  if (!node) throw new Error(`pas de fond pour « ${label} »`);
  return node;
}

const expectFocused = (label: string) => {
  expect(screen.getByText(label)).toHaveStyle({ color: colors.onFocusFill });
  const style = StyleSheet.flatten(buttonOf(label).props.style);
  expect(style.backgroundColor).toBe(colors.focusFill);
};
const expectNotFocused = (label: string) => {
  expect(screen.getByText(label)).toHaveStyle({ color: colors.text });
  expect(StyleSheet.flatten(buttonOf(label).props.style).backgroundColor).toBe(colors.surfaceRaised);
};

function shownStrings(): string[] {
  const out: string[] = [];
  const walk = (node: typeof screen.root | string) => {
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string') out.push(label);
    node.children.forEach(walk);
  };
  walk(screen.root);
  return out.filter((s) => s.trim() !== '');
}

const VOUVOIEMENT =
  /(?<![\p{L}\d_])(vous|votre|vos|êtes|pouvez|veuillez|ouvrez|saisissez|tapez|choisissez|vérifiez|scannez|appuyez|cliquez|sélectionnez|entrez|réessayez|connectez|patientez)(?![\p{L}\d_])/iu;
const ANGLAIS =
  /\b(play\w*|exit|back|start|stop|cancel|retry|settings|home|loading|error|close|next|previous|skip|resume|search|watch\w*|movies?|shows?|library|login|sign in|yes|done|enter|ok|live|trailers?)\b/i;

function expectMicroCopy() {
  const strings = shownStrings();
  expect(strings.length).toBeGreaterThan(0);
  for (const s of strings) {
    expect(s).not.toMatch(VOUVOIEMENT);
    expect(s.replace(/plex\.tv\/link/g, '')).not.toMatch(ANGLAIS);
    expect(s).not.toMatch(/!/);
  }
}

describe.each([
  ['démo', copy.hello],
  ['pire cas', helloWorst],
])('écran hello (%s)', (_name, content) => {
  const onStart = jest.fn();

  beforeEach(() => {
    onStart.mockClear();
    render(<HelloView content={content} onStart={onStart} />);
  });

  it('lance la connexion quand OK active le bouton', () => {
    press(SupportedKeys.Enter);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('rend le titre, le texte, le logo et un seul bouton nommé', () => {
    expect(screen.getByRole('header', { name: content.title })).toBeTruthy();
    expect(screen.getByText(content.body)).toBeTruthy();
    expect(screen.getByRole('image', { name: 'lucarne' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: content.start })).toBeTruthy();
  });

  it('met le focus sur le bouton au lancement, et le garde à la télécommande', () => {
    expectFocused(content.start);
    for (const key of [SupportedKeys.Up, SupportedKeys.Down, SupportedKeys.Left, SupportedKeys.Right]) {
      press(key);
      expectFocused(content.start);
    }
  });

  it('respecte la micro-copie', expectMicroCopy);
});

const server = (id: string, name: string, owned = true): PlexServer => ({
  id,
  name,
  owned,
  accessToken: null,
  connections: [],
});

const LONG_NAME = 'NAS-Synology-DS920plus-salon-famille-Lefebvre-avec-un-nom-sans-aucune-espace-possible';

describe('écran de connexion', () => {
  const handlers = {
    onCancel: jest.fn(),
    onChoose: jest.fn(),
    onRetry: jest.fn(),
    onChangeServer: jest.fn(),
  };

  beforeEach(() => {
    Object.values(handlers).forEach((handler) => handler.mockClear());
  });

  const renderState = (state: ConnexionState) => render(<ConnexionView state={state} {...handlers} />);

  it('montre le code en grand, le QR code vers plex.tv/link et un bouton Annuler qui a le focus', () => {
    renderState({ kind: 'code', code: '7K2P' });
    expect(screen.getByRole('header', { name: copy.connexion.title })).toBeTruthy();
    expect(screen.getByText(copy.connexion.instruction)).toBeTruthy();
    expect(screen.getByText('7K2P')).toBeTruthy();
    expect(screen.getByLabelText('7 K 2 P')).toBeTruthy();
    expect(screen.getByRole('image', { name: copy.connexion.qr })).toBeTruthy();
    expect(screen.getByText(copy.connexion.help)).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expectFocused(copy.connexion.cancel);
    expectMicroCopy();
    press(SupportedKeys.Enter);
    expect(handlers.onCancel).toHaveBeenCalledTimes(1);
  });

  it('affiche le code avec la police et la taille du jeton code', () => {
    renderState({ kind: 'code', code: '7K2P' });
    expect(screen.getByText('7K2P')).toHaveStyle({
      fontFamily: typeScale.code.fontFamily,
      fontSize: scaledPixels(typeScale.code.fontSize),
    });
  });

  it('dit que la recherche du serveur est en cours', () => {
    renderState({ kind: 'searching' });
    expect(screen.getByRole('header', { name: copy.connexion.searching })).toBeTruthy();
    expectFocused(copy.connexion.cancel);
    expectMicroCopy();
  });

  it('propose les serveurs, le premier a le focus, et se parcourt à la télécommande', () => {
    renderState({
      kind: 'choice',
      servers: [server('a', 'NAS'), server('b', 'Chez des amis', false), server('c', LONG_NAME)],
    });
    expect(screen.getByRole('header', { name: copy.connexion.choose })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: `NAS, ${copy.connexion.owned}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Chez des amis, ${copy.connexion.shared}` })).toBeTruthy();
    expectFocused('NAS');
    press(SupportedKeys.Down);
    expectFocused('Chez des amis');
    expectNotFocused('NAS');
    press(SupportedKeys.Enter);
    expect(handlers.onChoose).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    press(SupportedKeys.Down);
    expectFocused(LONG_NAME);
    press(SupportedKeys.Down);
    expectFocused(LONG_NAME);
    press(SupportedKeys.Up);
    press(SupportedKeys.Up);
    expectFocused('NAS');
    expectMicroCopy();
  });

  it('le serveur ne répond pas : Réessayer a le focus, puis Changer de serveur, puis Annuler', () => {
    renderState({ kind: 'failed', reason: 'server', canChange: true });
    expect(screen.getByRole('header', { name: copy.connexion.serverDown.title })).toBeTruthy();
    expect(screen.getByText(copy.connexion.serverDown.body)).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expectFocused(copy.connexion.retry);
    press(SupportedKeys.Enter);
    expect(handlers.onRetry).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Right);
    expectFocused(copy.connexion.changeServer);
    press(SupportedKeys.Enter);
    expect(handlers.onChangeServer).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Right);
    expectFocused(copy.connexion.cancel);
    expectMicroCopy();
  });

  it.each([
    ['noServer', copy.connexion.noServer],
    ['network', copy.connexion.network],
  ] as const)('échec « %s » : message et Réessayer, sans changer de serveur', (reason, message) => {
    renderState({ kind: 'failed', reason, canChange: false });
    expect(screen.getByRole('header', { name: message.title })).toBeTruthy();
    expect(screen.getByText(message.body)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.connexion.changeServer })).toBeNull();
    expectFocused(copy.connexion.retry);
    expectMicroCopy();
  });
});

describe('écran hello branché au navigateur', () => {
  it('affiche la micro-copie de la démo hors du web', () => {
    render(<HelloScreen />);
    expect(screen.getByRole('header', { name: copy.hello.title })).toBeTruthy();
  });
});

describe('commandes du lecteur', () => {
  const onPlayPause = jest.fn();
  const onExit = jest.fn();
  const onTracks = jest.fn();

  const renderOverlay = (paused: boolean) =>
    render(
      <SpatialNavigationRoot>
        <VideoOverlay
          visible
          paused={paused}
          onPlayPause={onPlayPause}
          onExit={onExit}
          onTracks={onTracks}
          currentTime={1932}
          duration={5400}
          title="Titre"
        />
      </SpatialNavigationRoot>,
    );

  beforeEach(() => {
    onPlayPause.mockClear();
    onExit.mockClear();
    onTracks.mockClear();
  });

  it.each([
    [true, copy.player.play],
    [false, copy.player.pause],
  ])('en pause=%s : %s, Audio et sous-titres et la progression, sans Quitter', (paused, playLabel) => {
    renderOverlay(paused);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: playLabel })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.player.tracks })).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.player.exit })).toBeNull();
    expect(screen.getByRole('progressbar', { name: copy.player.progress })).toBeTruthy();
    expect(screen.getByText(copy.player.tracks)).toHaveStyle({ color: colors.text });
    expectMicroCopy();
  });

  it('OK active ce qui a le focus, Bas puis Droite passent à Audio et sous-titres, sans piège', () => {
    renderOverlay(false);
    press(SupportedKeys.Enter);
    expect(onPlayPause).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Down);
    press(SupportedKeys.Right);
    expect(screen.getByText(copy.player.tracks)).toHaveStyle({ color: colors.onFocusFill });
    press(SupportedKeys.Left);
    expect(screen.getByText(copy.player.tracks)).toHaveStyle({ color: colors.text });
  });

  it('lecteur d’écran : la première activation d’un bouton sans focus lui donne le focus', () => {
    renderOverlay(false);
    const activate = () =>
      fireEvent(screen.getByRole('button', { name: copy.player.tracks }), 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });
    activate();
    expect(onTracks).not.toHaveBeenCalled();
    expect(screen.getByText(copy.player.tracks)).toHaveStyle({ color: colors.onFocusFill });
    activate();
    expect(onTracks).toHaveBeenCalledTimes(1);
    expect(onPlayPause).not.toHaveBeenCalled();
  });

  it('ne pose aucun voile plein sur la vidéo', () => {
    renderOverlay(false);
    expect(StyleSheet.flatten(screen.getByTestId('video-overlay').props.style).backgroundColor).toBeUndefined();
  });
});

describe('erreur de lecture', () => {
  it('dit ce qui se passe et propose de revenir, avec le focus', () => {
    const onBack = jest.fn();
    render(
      <SpatialNavigationRoot>
        <PlayerError onBack={onBack} />
      </SpatialNavigationRoot>,
    );
    expect(screen.getByRole('header', { name: copy.player.unreadable })).toBeTruthy();
    expectFocused(copy.player.back);
    press(SupportedKeys.Enter);
    expect(onBack).toHaveBeenCalledTimes(1);
    expectMicroCopy();
  });
});

describe('bouton', () => {
  it('s’active par l’action « activer » du lecteur d’écran', () => {
    const onBack = jest.fn();
    render(
      <SpatialNavigationRoot>
        <PlayerError onBack={onBack} />
      </SpatialNavigationRoot>,
    );
    fireEvent(screen.getByRole('button', { name: copy.player.back }), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('écran Réglages', () => {
  const onBack = jest.fn();
  const system = { reduceMotion: async () => false, highContrast: async () => false };

  beforeEach(async () => {
    onBack.mockClear();
    await AsyncStorage.clear();
    resetPreferencesForTests();
    render(
      <AccessibilityProvider system={system}>
        <SettingsView onBack={onBack} />
      </AccessibilityProvider>,
    );
    await act(async () => {});
  });

  const expectRowFocused = (label: string) => {
    expect(screen.getAllByTestId('focus-ring')).toHaveLength(1);
    expect(within(screen.getByLabelText(label)).queryAllByTestId('focus-ring')).toHaveLength(1);
  };

  const LABELS = [
    'Passer les génériques : activé',
    'Enchaîner les épisodes : activé',
    'Qualité maximale : Automatique',
    'Avance et recul : 10 s',
    'Réduire les animations : désactivé',
    'Contraste renforcé : désactivé',
    copy.settings.back,
  ];

  it('parcourt chaque réglage sans piège, un bouton nommé par action', () => {
    expect(screen.getAllByRole('button')).toHaveLength(LABELS.length);
    LABELS.forEach((label, index) => {
      if (index > 0) press(SupportedKeys.Down);
      expectRowFocused(label);
    });
    press(SupportedKeys.Down);
    expectRowFocused(copy.settings.back);
    press(SupportedKeys.Enter);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('change chaque réglage avec la touche centrale, et le nom lu le dit', async () => {
    const changed = [
      'Passer les génériques : désactivé',
      'Enchaîner les épisodes : désactivé',
      'Qualité maximale : 1080p',
      'Avance et recul : 15 s',
      'Réduire les animations : activé',
      'Contraste renforcé : activé',
    ];
    for (const [index, label] of changed.entries()) {
      if (index > 0) press(SupportedKeys.Down);
      press(SupportedKeys.Enter);
      await act(async () => {});
      expectRowFocused(label);
    }
  });

  it('montre la version de l’appli', () => {
    expect(screen.getByTestId('settings-version').props.children).toContain(APP_VERSION);
  });

  it('demande un second appui avant de déconnecter', async () => {
    screen.unmount();
    const onSignOut = jest.fn();
    render(<SettingsView onBack={onBack} onSignOut={onSignOut} />);
    await act(async () => {});
    for (let i = 0; i < 6; i += 1) press(SupportedKeys.Down);
    press(SupportedKeys.Enter);
    expect(onSignOut).not.toHaveBeenCalled();
    expectRowFocused(copy.settings.signOut.confirm);
    press(SupportedKeys.Enter);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it.each(Object.keys(copy.settings.update.status) as (keyof typeof copy.settings.update.status)[])(
    'annonce l’état %s de la mise à jour, avec ou sans installateur',
    async (status) => {
      for (const installable of [true, false]) {
        screen.unmount();
        const select = jest.fn();
        render(<SettingsView onBack={onBack} update={{ status, latest: '9.9.9', installable, select }} />);
        await act(async () => {});
        expect(screen.queryAllByTestId('settings-auto-update')).toHaveLength(installable ? 1 : 0);
        for (let i = 0; i < (installable ? 7 : 6); i += 1) press(SupportedKeys.Down);
        press(SupportedKeys.Enter);
        expect(select).toHaveBeenCalledTimes(1);
        expectMicroCopy();
      }
    },
  );

  it('respecte la micro-copie', expectMicroCopy);
});

const ART_A = 'data:image/png;base64,AAAA';
const ART_B = 'data:image/png;base64,BBBB';
const ART_C = 'data:image/png;base64,CCCC';

const system = (reduceMotion: boolean, highContrast: boolean): SystemAccessibility => ({
  reduceMotion: async () => reduceMotion,
  highContrast: async () => highContrast,
});

const wrapped = (node: React.ReactElement, reduceMotion = false, highContrast = false) => (
  <AccessibilityProvider system={system(reduceMotion, highContrast)}>
    <PlexProvider>{node}</PlexProvider>
  </AccessibilityProvider>
);

async function renderWithSettings(node: React.ReactElement, reduceMotion = false, highContrast = false) {
  const view = render(wrapped(node, reduceMotion, highContrast));
  await act(async () => {});
  return view;
}

const FRAME_MS = 16;
const settle = (ms: number) => {
  for (let elapsed = 0; elapsed <= ms + FRAME_MS; elapsed += FRAME_MS) act(() => jest.advanceTimersByTime(FRAME_MS));
};

const images = () => screen.UNSAFE_getAllByType(Image);

describe('Backdrop', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('pose les deux voiles des jetons sur le fond uni, sans image', async () => {
    await renderWithSettings(<Backdrop path={null} />);
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    const children = screen.getByTestId('backdrop').children as unknown as { props: { style: StyleProp<ViewStyle> } }[];
    const gradients = children.map(
      (child) => (StyleSheet.flatten(child.props.style) as GradientStyle).experimental_backgroundImage,
    );
    expect(gradients).toContain(gradientImage('heroSide'));
    expect(gradients).toContain(gradientImage('heroBottom'));
    expect(StyleSheet.flatten(screen.getByTestId('backdrop').props.style).backgroundColor).toBe(colors.bg);
  });

  it('couvre l’écran comme le banc : image et racine en absoluteFill, sans taille ni échelle explicites', async () => {
    await renderWithSettings(<Backdrop path={ART_A} />);
    const photo = StyleSheet.flatten(images()[0].props.style);
    expect(photo).toMatchObject(StyleSheet.absoluteFillObject);
    expect(photo.width).toBeUndefined();
    expect(photo.height).toBeUndefined();
    expect(photo.transform).toBeUndefined();
    expect(images()[0].props.resizeMode).toBe('cover');
    expect(screen.getByTestId('backdrop-layer')).toBeTruthy();
    const rootNode = screen.getByTestId('backdrop');
    const rootStyle = StyleSheet.flatten(rootNode.props.style);
    expect(rootStyle).toMatchObject(StyleSheet.absoluteFillObject);
    expect(rootStyle.width).toBeUndefined();
    expect(rootStyle.overflow).toBeUndefined();
    for (const id of ['backdrop-veil-side', 'backdrop-veil-bottom']) {
      const veil = screen.getByTestId(id);
      expect(veil.props.pointerEvents).toBe('none');
      expect(StyleSheet.flatten(veil.props.style)).toMatchObject(StyleSheet.absoluteFillObject);
    }
  });

  it('ne pose qu’une couche opaque par image : aucun aplat de fond sous l’image hors du fond uni', async () => {
    await renderWithSettings(<Backdrop path={ART_A} />);
    const root = screen.getByTestId('backdrop');
    expect(StyleSheet.flatten(root.props.style).backgroundColor).toBe(colors.bg);
    expect(StyleSheet.flatten(images()[0].props.style).backgroundColor).toBe(colors.surface);
  });

  it('fait un fondu enchaîné et ne garde jamais plus de deux images', async () => {
    const view = await renderWithSettings(<Backdrop path={ART_A} />);
    expect(images()).toHaveLength(1);
    fireEvent(images()[0], 'load');
    settle(motion.hero.durationMs);

    const swap = (path: string) => view.rerender(wrapped(<Backdrop path={path} />));
    swap(ART_B);
    expect(images()).toHaveLength(2);
    swap(ART_C);
    expect(images()).toHaveLength(2);
    expect(images().map((node) => (node.props.source as { uri: string }).uri)).toEqual([ART_A, ART_C]);

    fireEvent(images()[1], 'load');
    settle(motion.hero.durationMs);
    expect(images()).toHaveLength(1);
    expect((images()[0].props.source as { uri: string }).uri).toBe(ART_C);
  });

  it('abandonne une image en erreur et garde la précédente', async () => {
    const view = await renderWithSettings(<Backdrop path={ART_A} />);
    fireEvent(images()[0], 'load');
    settle(motion.hero.durationMs);
    view.rerender(wrapped(<Backdrop path={ART_B} />));
    fireEvent(images()[1], 'error');
    expect(images()).toHaveLength(1);
    expect((images()[0].props.source as { uri: string }).uri).toBe(ART_A);
  });

  it('retombe sur le fond uni quand la seule image est en erreur', async () => {
    await renderWithSettings(<Backdrop path={ART_A} />);
    fireEvent(images()[0], 'error');
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });

  it('se vide quand l’élément n’a pas d’art', async () => {
    const view = await renderWithSettings(<Backdrop path={ART_A} />);
    view.rerender(wrapped(<Backdrop path={null} />));
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });

  it('avec le mouvement réduit, le fondu dure crossfadeMs au lieu de motion.hero', async () => {
    const view = await renderWithSettings(<Backdrop path={ART_A} />, true);
    fireEvent(images()[0], 'load');
    settle(motion.reduced.crossfadeMs);
    view.rerender(wrapped(<Backdrop path={ART_B} />, true));
    expect(images()).toHaveLength(2);
    fireEvent(images()[1], 'load');
    settle(motion.reduced.crossfadeMs);
    expect(images()).toHaveLength(1);
  });
});

describe('useLift', () => {
  it('ne lance aucune animation native au montage d’une carte au repos', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const Probe = ({ focused }: { focused: boolean }) => {
      useLift(focused, 1.1);
      return null;
    };
    const view = await renderWithSettings(<Probe focused={false} />);
    expect(timing).not.toHaveBeenCalled();
    view.rerender(wrapped(<Probe focused />));
    expect(timing).toHaveBeenCalledTimes(2);
    timing.mockRestore();
  });

  it('démarre une carte montée dans un groupe actif à l’opacité atténuée, sans animation', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const Probe = ({ dimmed }: { dimmed: boolean }) => {
      useLift(false, 1.1, undefined, dimmed);
      return null;
    };
    await renderWithSettings(<Probe dimmed />);
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });

  it('n’anime que l’opacité quand seul le groupe change de focus', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const Probe = ({ dimmed }: { dimmed: boolean }) => {
      useLift(false, 1.1, undefined, dimmed);
      return null;
    };
    const view = await renderWithSettings(<Probe dimmed={false} />);
    view.rerender(wrapped(<Probe dimmed />));
    expect(timing).toHaveBeenCalledTimes(1);
    timing.mockRestore();
  });
});

describe('Material', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('prend materialSolid sans image', async () => {
    await renderWithSettings(
      <Material path={null}>
        <Text>Fichier</Text>
      </Material>,
    );
    expect(screen.getByTestId('material-solid')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    expect(StyleSheet.flatten(screen.getByTestId('material-solid').props.style).backgroundColor).toBe(
      colors.materialSolid,
    );
    expect(within(screen.getByTestId('material')).getByText('Fichier')).toBeTruthy();
  });

  it('clippe l’image floutée dans un conteneur arrondi, sans animer le clip', async () => {
    await renderWithSettings(<Material path={ART_A} />);
    const clip = screen.getByTestId('material-clip');
    expect(StyleSheet.flatten(clip.props.style)).toMatchObject({
      ...StyleSheet.absoluteFillObject,
      overflow: 'hidden',
      borderRadius: scaledPixels(radius.xl),
    });
    expect(StyleSheet.flatten(screen.getByTestId('material').props.style).overflow).toBe('hidden');
    const photo = StyleSheet.flatten(images()[0].props.style);
    expect(photo).toMatchObject({
      position: 'absolute',
      top: 0,
      left: 0,
      width: Dimensions.get('window').width,
      height: Dimensions.get('window').height,
    });
    expect(clip.props.collapsable).toBe(false);
    expect(screen.getByTestId('material').props.collapsable).toBe(false);
    expect(within(clip).getByTestId('material-solid')).toBeTruthy();
  });

  it('reste en materialSolid pendant le chargement, puis prend la teinte material', async () => {
    await renderWithSettings(<Material path={ART_A} />);
    expect(screen.getByTestId('material-solid')).toBeTruthy();
    expect(images()[0].props.blurRadius).toBe(image.backdropBlur.blur);
    fireEvent(images()[0], 'load');
    expect(StyleSheet.flatten(screen.getByTestId('material-tint').props.style).backgroundColor).toBe(colors.material);
  });

  it('revient à materialSolid quand l’image est en erreur', async () => {
    await renderWithSettings(<Material path={ART_A} />);
    fireEvent(images()[0], 'load');
    fireEvent(images()[0], 'error');
    expect(screen.getByTestId('material-solid')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });

  it('en Contraste renforcé, n’affiche aucune image et prend materialSolid', async () => {
    await renderWithSettings(<Material path={ART_A} />, false, true);
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    expect(screen.getByTestId('material-solid')).toBeTruthy();
  });

  it('glisse de motion.panel.slide en entrant, et ne glisse pas avec le mouvement réduit', async () => {
    const slide = async (reduced: boolean) => {
      await renderWithSettings(<Material path={null} />, reduced);
      const translateY = StyleSheet.flatten(screen.getByTestId('material').props.style).transform[0].translateY;
      screen.unmount();
      return translateY;
    };
    expect(await slide(false)).toBe(scaledPixels(motion.panel.slide));
    expect(await slide(true)).toBe(0);
  });
});

describe('fiche film', () => {
  const stream = (id: number, streamType: number, displayTitle: string) => ({
    id,
    streamType,
    language: null,
    codec: null,
    channels: null,
    displayTitle,
    selected: false,
  });

  const film = (over: Partial<PlexItem> = {}): PlexItem => ({
    ratingKey: '900',
    type: 'movie',
    title: 'Vent d’ouest',
    year: 2024,
    summary: 'Une gardienne de phare reçoit la visite d’un frère qu’elle n’a pas vu depuis vingt ans.',
    duration: 6720000,
    viewOffset: 2472000,
    viewCount: 0,
    thumb: ART_C,
    art: ART_A,
    genre: 'Drame',
    contentRating: 'fr/Tous publics',
    index: null,
    parentIndex: null,
    parentRatingKey: null,
    parentTitle: null,
    parentThumb: null,
    grandparentRatingKey: null,
    grandparentTitle: null,
    grandparentThumb: null,
    grandparentArt: null,
    leafCount: null,
    viewedLeafCount: null,
    childCount: null,
    media: [
      {
        id: 1,
        videoResolution: '4k',
        container: 'mkv',
        videoCodec: 'hevc',
        audioCodec: 'eac3',
        bitrate: null,
        videoProfile: null,
        parts: [
          {
            id: 1,
            key: null,
            duration: null,
            container: 'mkv',
            streams: [stream(1, 2, 'Français 5.1'), stream(2, 2, 'Anglais 5.1'), stream(3, 3, 'Français')],
          },
        ],
      },
    ],
    ...over,
  });

  const onPlay = jest.fn();
  const onTracks = jest.fn();
  const onBack = jest.fn();

  const renderFilm = (item: PlexItem, reduceMotion = false, highContrast = false) =>
    renderWithSettings(
      <DetailView
        item={item}
        seasons={[]}
        seasonKey={null}
        episodes={{ status: 'ready', data: [] }}
        onSeason={jest.fn()}
        onEpisode={jest.fn()}
        onBack={onBack}
        onRetryEpisodes={jest.fn()}
        onPlay={onPlay}
        onTracks={onTracks}
      />,
      reduceMotion,
      highContrast,
    );

  beforeEach(async () => {
    await AsyncStorage.clear();
    onPlay.mockClear();
    onTracks.mockClear();
    onBack.mockClear();
  });

  it('met le focus sur Reprendre à 41:12, parcourt les trois boutons sans piège, sans bouton Revenir', async () => {
    await renderFilm(film());
    expectFocused('Reprendre à 41:12');
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: copy.detail.back })).toBeNull();
    await press(SupportedKeys.Right);
    expectFocused('Depuis le début');
    expect(StyleSheet.flatten(buttonOf('Reprendre à 41:12').props.style).backgroundColor).toBe(colors.control);
    await press(SupportedKeys.Right);
    expectFocused('Audio et sous-titres');
    for (const key of [SupportedKeys.Right, SupportedKeys.Up, SupportedKeys.Down]) {
      await press(key);
      expectFocused('Audio et sous-titres');
    }
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Left);
    expectFocused('Reprendre à 41:12');
  });

  it('OK sur chaque bouton lance l’action qu’il annonce', async () => {
    const item = film();
    await renderFilm(item);
    await press(SupportedKeys.Enter);
    expect(onPlay).toHaveBeenLastCalledWith(item, false);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(onPlay).toHaveBeenLastCalledWith(item, true);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(onTracks).toHaveBeenCalledWith(item);
  });

  describe('fiche d’épisode', () => {
    const ART_SHOW = 'data:image/png;base64,DDDD';
    const episode = (over: Partial<PlexItem> = {}) =>
      film({
        type: 'episode',
        ratingKey: '901',
        title: 'La fête du village',
        year: 2022,
        duration: 3600000,
        viewOffset: null,
        genre: null,
        contentRating: null,
        index: 1,
        parentIndex: 1,
        grandparentTitle: '1923',
        grandparentArt: ART_SHOW,
        art: null,
        thumb: ART_C,
        ...over,
      });

    it('Lire prend le focus, lance depuis le début, sans bouton Revenir', async () => {
      const item = episode();
      await renderFilm(item);
      expectFocused(copy.detail.play);
      expect(screen.queryByRole('button', { name: copy.detail.back })).toBeNull();
      await press(SupportedKeys.Enter);
      expect(onPlay).toHaveBeenLastCalledWith(item, true);
      expect(onBack).not.toHaveBeenCalled();
    });

    it('entamé : Reprendre à, Depuis le début, Audio et sous-titres, Marquer comme vu', async () => {
      const item = episode({ viewOffset: 2472000 });
      await renderFilm(item);
      expect(screen.getAllByRole('button')).toHaveLength(4);
      expectFocused('Reprendre à 41:12');
      await press(SupportedKeys.Enter);
      expect(onPlay).toHaveBeenLastCalledWith(item, false);
      await press(SupportedKeys.Right);
      expectFocused(copy.detail.fromStart);
      await press(SupportedKeys.Enter);
      expect(onPlay).toHaveBeenLastCalledWith(item, true);
    });

    it.each([
      ['contraste normal', false],
      ['contraste renforcé', true],
    ])('chaque bouton focalisé a un libellé onFocusFill sur focusFill (%s)', async (_mode, contrast) => {
      await renderFilm(episode({ viewOffset: 2472000 }), true, contrast);
      const names = ['Reprendre à 41:12', copy.detail.fromStart, copy.detail.tracksButton, copy.detail.markWatched];
      for (const name of names) {
        expectFocused(name);
        for (const other of names.filter((n) => n !== name))
          expect(screen.getByText(other)).toHaveStyle({ color: colors.text });
        await press(SupportedKeys.Right);
      }
    });

    it('même mise en page que la fiche film : sur-titre, titre, faits, panneau, fond de la série', async () => {
      await renderFilm(episode({ viewOffset: 2472000 }));
      expect(screen.getByTestId('detail-overline')).toHaveTextContent('1923 · Saison 1 · Épisode 1');
      expect(screen.getByRole('header', { name: 'La fête du village' })).toHaveStyle({ fontSize: scaledPixels(76) });
      expect(screen.getByText('2022 · 1 h 00')).toBeTruthy();
      expect(within(screen.getByTestId('detail-quality')).getByText('4K')).toBeTruthy();
      expect(within(screen.getByTestId('detail-progress')).getByText('encore 19 min')).toBeTruthy();
      expect(screen.getByTestId('backdrop')).toBeTruthy();
      expect(screen.getByTestId('material')).toBeTruthy();
      const panel = within(screen.getByTestId('detail-tracks'));
      expect(panel.getByText('4K · HEVC · MKV')).toBeTruthy();
      expect(panel.getByText('Français, Anglais')).toBeTruthy();
      const uris = images().map((node) => (node.props.source as { uri: string }).uri);
      expect(uris).toContain(ART_SHOW);
      expect(uris).not.toContain(ART_C);
      expectMicroCopy();
    });

    it('fond : art de l’épisode, sinon art de la série, sinon la vignette', async () => {
      await renderFilm(episode({ art: ART_A }));
      expect(images().map((node) => (node.props.source as { uri: string }).uri)).toContain(ART_A);
      screen.unmount();
      await renderFilm(episode({ grandparentArt: null }));
      expect(images().map((node) => (node.props.source as { uri: string }).uri)).toContain(ART_C);
    });

    describe('pire cas', () => {
      it('aucune image à aucun niveau : fond uni, panneau en materialSolid, boutons là', async () => {
        await renderFilm(episode({ art: null, grandparentArt: null, thumb: null }));
        expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
        expect(screen.getByTestId('material-solid')).toBeTruthy();
        expectFocused(copy.detail.play);
      });

      it('titre et série de 80 caractères ou plus : deux lignes pour le titre, une pour le sur-titre', async () => {
        const long = 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes';
        await renderFilm(episode({ title: long, grandparentTitle: long }));
        expect(screen.getByRole('header', { name: long }).props.numberOfLines).toBe(2);
        const overline = within(screen.getByTestId('detail-overline'));
        expect(overline.getByText(long).props.numberOfLines).toBe(1);
        expect(StyleSheet.flatten(overline.getByText(long).props.style).flexShrink).toBe(1);
        expect(screen.getByTestId('detail-place')).toHaveTextContent('· Saison 1 · Épisode 1');
        expect(StyleSheet.flatten(screen.getByTestId('detail-place').props.style).flexShrink).toBe(0);
        expectFocused(copy.detail.play);
        expectMicroCopy();
      });

      it('sans piste, sans série, sans numéro : le panneau dit Aucun, pas de bouton Audio', async () => {
        await renderFilm(episode({ media: [], grandparentTitle: null, index: null, parentIndex: null, summary: '' }));
        const panel = within(screen.getByTestId('detail-tracks'));
        expect(panel.getAllByText(copy.detail.none)).toHaveLength(2);
        expect(screen.getByText('Saison ? · Épisode ?')).toBeTruthy();
        expect(screen.getAllByRole('button')).toHaveLength(2);
        expectFocused(copy.detail.play);
      });
    });
  });

  it('montre l’image de fond et le panneau, sans affiche', async () => {
    await renderFilm(film());
    expect(screen.getByTestId('backdrop')).toBeTruthy();
    expect(screen.getByTestId('material')).toBeTruthy();
    const dock = StyleSheet.flatten(screen.getByTestId('detail-dock').props.style);
    expect(dock).toMatchObject({ position: 'absolute', left: 0, right: 0 });
    expect(dock.width).toBeUndefined();
    const uris = images().map((node) => (node.props.source as { uri: string }).uri);
    expect(uris).toContain(ART_A);
    expect(uris).not.toContain(ART_C);
    expect(screen.getByText('Films')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Vent d’ouest' })).toHaveStyle({ fontSize: scaledPixels(76) });
    expect(screen.getByText('2024 · 1 h 52 · Drame · Tous publics')).toBeTruthy();
    expect(within(screen.getByTestId('detail-quality')).getByText('4K')).toBeTruthy();
    expect(within(screen.getByTestId('detail-progress')).getByText('encore 1 h 11')).toBeTruthy();
    const panel = within(screen.getByTestId('detail-tracks'));
    expect(panel.getByText('4K · HEVC · MKV')).toBeTruthy();
    expect(panel.getByText('Français, Anglais')).toBeTruthy();
    expect(panel.getByText('Français')).toBeTruthy();
  });

  it('respecte la micro-copie', async () => {
    await renderFilm(film());
    expectMicroCopy();
  });

  it('sans reprise : Lire a le focus, sans Depuis le début ni progression', async () => {
    await renderFilm(film({ viewOffset: null }));
    expectFocused('Lire');
    expect(screen.queryByText('Depuis le début')).toBeNull();
    expect(screen.queryByTestId('detail-progress')).toBeNull();
    expectMicroCopy();
  });

  describe('pire cas', () => {
    const LONG = 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes';

    it('titre de 80 caractères ou plus : deux lignes au plus, boutons et panneau toujours là', async () => {
      expect(LONG.length).toBeGreaterThanOrEqual(80);
      await renderFilm(film({ title: LONG, genre: 'Science-fiction et fantastique' }));
      const title = screen.getByRole('header', { name: LONG });
      expect(title.props.numberOfLines).toBe(2);
      expectFocused('Reprendre à 41:12');
      expect(screen.getByTestId('material')).toBeTruthy();
      expectMicroCopy();
    });

    it('résumé vide : rien à la place', async () => {
      await renderFilm(film({ summary: '' }));
      expect(screen.queryByText(/gardienne/)).toBeNull();
      expectFocused('Reprendre à 41:12');
    });

    it('pas de piste : le panneau dit Aucun, et le bouton Audio et sous-titres disparaît', async () => {
      await renderFilm(film({ media: [] }));
      const panel = within(screen.getByTestId('detail-tracks'));
      expect(panel.getAllByText(copy.detail.none)).toHaveLength(2);
      expect(panel.queryByText(copy.detail.file)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Audio et sous-titres' })).toBeNull();
      expect(screen.queryByTestId('detail-quality')).toBeNull();
      expectFocused('Reprendre à 41:12');
      await press(SupportedKeys.Right);
      await press(SupportedKeys.Right);
      expectFocused('Depuis le début');
      expectMicroCopy();
    });

    it('film sans art : fond uni, l’affiche n’est pas étirée en fond', async () => {
      await renderFilm(film({ art: null, thumb: ART_C }));
      expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
      expect(screen.getByTestId('material-solid')).toBeTruthy();
      expectFocused('Reprendre à 41:12');
    });

    it('pas d’art : fond uni, panneau en materialSolid, aucune image', async () => {
      await renderFilm(film({ art: null, thumb: null }));
      expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
      expect(screen.getByTestId('material-solid')).toBeTruthy();
      expectFocused('Reprendre à 41:12');
    });

    it('image de fond en erreur : le panneau retombe sur materialSolid', async () => {
      await renderFilm(film());
      for (const node of images()) fireEvent(node, 'error');
      expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
      expect(screen.getByTestId('material-solid')).toBeTruthy();
    });

    it('sans année, durée, genre ni classification : pas de ligne vide', async () => {
      await renderFilm(
        film({ year: null, duration: null, genre: null, contentRating: null, viewOffset: null, media: [] }),
      );
      expect(screen.queryByText(/·/)).toBeNull();
      expectFocused('Lire');
    });
  });

  it('en Contraste renforcé, le panneau est opaque et le texte garde ses couleurs de jeton', async () => {
    await renderFilm(film(), false, true);
    expect(screen.getByTestId('material-solid')).toBeTruthy();
    expect(screen.getByText('Fichier')).toHaveStyle({ color: colors.textMuted });
    expectFocused('Reprendre à 41:12');
  });

  it('avec Réduire les animations, rien ne glisse et le focus reste en place', async () => {
    await renderFilm(film(), true);
    expect(StyleSheet.flatten(screen.getByTestId('material').props.style).transform[0].translateY).toBe(0);
    expectFocused('Reprendre à 41:12');
  });

  it('ne lit aucun événement de mise en page : rien à effacer par Vega', async () => {
    await renderFilm(film());
    const root = screen.getByTestId('detail-screen');
    const hasLayout = (node: { props: { onLayout?: unknown } }) => typeof node.props.onLayout === 'function';
    const withLayout = [root, ...root.findAll(hasLayout)].filter(hasLayout);
    expect(withLayout).toHaveLength(0);
  });
});

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import type { PlexItem } from '@lucarne/plex';
import { colors, gradientImage, layout, motion, ux } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import VideoOverlay, { overlayFadeMs } from '@lucarne/shared-ui/src/components/player/VideoOverlay';
import ScrubOverlay from '@lucarne/shared-ui/src/components/player/ScrubOverlay';
import { ICON_INSET } from '@lucarne/shared-ui/src/components/player/TransportButton';
import { endClock, playedQuality, playerHeading } from '@lucarne/shared-ui/src/components/player/heading';
import { press, SupportedKeys } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const HIDDEN = { includeHiddenElements: true };
const DURATION = 5400;
const TIME = 1932;

const handlers = () => ({
  onPlayPause: jest.fn(),
  onExit: jest.fn(),
  onTracks: jest.fn(),
  onNext: jest.fn(),
});

type Props = Partial<React.ComponentProps<typeof VideoOverlay>>;

function renderOverlay(props: Props = {}) {
  const h = handlers();
  const all = {
    visible: true,
    paused: false,
    currentTime: TIME,
    duration: DURATION,
    title: 'Les Lumières de la ville basse',
    ...h,
    ...props,
  };
  const view = render(
    <SpatialNavigationRoot>
      <VideoOverlay {...all} />
    </SpatialNavigationRoot>,
  );
  const rerender = (next: Props) =>
    view.rerender(
      <SpatialNavigationRoot>
        <VideoOverlay {...all} {...next} />
      </SpatialNavigationRoot>,
    );
  return { ...h, rerender };
}

type Instance = ReturnType<typeof screen.getByTestId>;

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

function faceOf(testID: string) {
  const found = screen
    .getByTestId(testID)
    .findAll(
      (node: Instance) =>
        typeof node.type === 'string' && StyleSheet.flatten(node.props.style)?.backgroundColor !== undefined,
    );
  if (found.length === 0) throw new Error(`pas de fond pour ${testID}`);
  return StyleSheet.flatten(found[0].props.style);
}

const focused = (testID: string) => faceOf(testID).backgroundColor === colors.focusFill;

const elapse = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

describe('commandes du lecteur : mise en page', () => {
  it('aucun voile plein sur la vidéo : deux dégradés noirs, en haut et en bas, aux hauteurs des jetons', () => {
    renderOverlay();
    expect(flat('video-overlay').backgroundColor).toBeUndefined();
    const top = flat('player-scrim-top');
    const bottom = flat('player-scrim-bottom');
    expect(top).toMatchObject({ top: 0, height: ux(layout.player.scrimTop) });
    expect(bottom).toMatchObject({ bottom: 0, height: ux(layout.player.scrimBottom) });
    expect(top.backgroundColor).toBeUndefined();
    expect(bottom.backgroundColor).toBeUndefined();
    expect(top.experimental_backgroundImage).toBe(gradientImage('playerTop'));
    expect(bottom.experimental_backgroundImage).toBe(gradientImage('playerBottom'));
    expect(gradientImage('playerBottom')).toMatch(
      /^linear-gradient\(to bottom, rgba\(0, 0, 0, 0\) 0%.*rgba\(0, 0, 0, 0\.75\) 100%\)$/,
    );
    expect(gradientImage('playerTop')).toMatch(/rgba\(0, 0, 0, 0\) 100%\)$/);
  });

  it('titre en haut à gauche dans la zone sûre, sans bouton Quitter', () => {
    renderOverlay();
    expect(screen.getByRole('header', { name: 'Les Lumières de la ville basse' })).toBeTruthy();
    expect(flat('player-heading')).toMatchObject({ top: ux(layout.content.y), start: ux(layout.content.x) });
    expect(screen.queryByRole('button', { name: copy.player.exit })).toBeNull();
    expect(screen.queryByText(copy.player.exit)).toBeNull();
  });

  it('épisode : la série en titre, puis saison, épisode et titre de l’épisode', () => {
    const episode = {
      type: 'episode',
      title: 'Une longue nuit',
      grandparentTitle: 'Le Bureau',
      index: 4,
      parentIndex: 2,
    } as PlexItem;
    expect(playerHeading(episode)).toEqual({ title: 'Le Bureau', subtitle: 'S2 · É4 · Une longue nuit' });
    expect(playerHeading({ type: 'movie', title: 'Neige' } as PlexItem)).toEqual({ title: 'Neige', subtitle: null });
    renderOverlay(playerHeading(episode));
    expect(screen.getByText('Le Bureau')).toBeTruthy();
    expect(screen.getByTestId('player-facts')).toHaveTextContent('S2 · É4 · Une longue nuit · 1 h 30');
  });

  it('en-tête : durée du titre et puce de la qualité lue', () => {
    renderOverlay({ title: 'Neige', subtitle: null, quality: '720p' });
    expect(screen.getByTestId('player-length')).toHaveTextContent(/^1 h 30$/);
    expect(screen.getByTestId('player-quality')).toHaveTextContent('720p');
    expect(screen.getByLabelText('Qualité 720p')).toBeTruthy();
  });

  it('sans qualité connue, pas de puce', () => {
    renderOverlay({ title: 'Neige', quality: null });
    expect(screen.queryByTestId('player-quality')).toBeNull();
  });

  it('qualité lue : palier du transcodage, jamais au-dessus du fichier', () => {
    const p720 = { maxVideoBitrateKbps: 4000, size: '1280x720', label: '720p 4 Mbit/s' };
    const p1080 = { maxVideoBitrateKbps: 8000, size: '1920x1080', label: '1080p 8 Mbit/s' };
    expect(playedQuality({ videoResolution: '1080' }, undefined)).toBe('1080p');
    expect(playedQuality({ videoResolution: '4k' }, undefined)).toBe('4K');
    expect(playedQuality({ videoResolution: '1080' }, p720)).toBe('720p');
    expect(playedQuality({ videoResolution: '720' }, p1080)).toBe('720p');
    expect(playedQuality({ videoResolution: 'sd' }, p720)).toBe('SD');
    expect(playedQuality({ videoResolution: null }, p720)).toBe('720p');
  });

  it('heure de fin à côté du temps restant', () => {
    jest.setSystemTime(new Date(2026, 10, 22, 14, 30, 0));
    renderOverlay();
    expect(screen.getByTestId('player-ends-at')).toHaveTextContent('fin à 15 h 27');
    expect(endClock(0, new Date(2026, 10, 22, 9, 5, 0).getTime())).toBe('fin à 9 h 05');
    expect(endClock(-30, new Date(2026, 10, 22, 23, 59, 0).getTime())).toBe('fin à 23 h 59');
  });

  it('sans titre, ni voile du haut ni en-tête', () => {
    renderOverlay({ title: undefined });
    expect(screen.queryByTestId('player-scrim-top')).toBeNull();
    expect(screen.queryByTestId('player-heading')).toBeNull();
    expect(screen.getByTestId('player-scrim-bottom')).toBeTruthy();
  });

  it('bloc du bas sur une seule grille : barre pleine largeur, temps écoulé et restant, rangée calée sur le bord de la barre', () => {
    renderOverlay();
    expect(flat('player-bottom')).toMatchObject({
      position: 'absolute',
      start: ux(layout.content.x),
      end: ux(layout.content.x),
      bottom: ux(layout.content.y),
    });
    expect(flat('seek-bar')).toMatchObject({ alignSelf: 'stretch', height: ux(layout.player.barHeight) });
    expect(screen.getByTestId('player-elapsed')).toHaveTextContent('32:12');
    expect(screen.getByTestId('player-remaining')).toHaveTextContent('−57:48');
    expect(flat('seek-bar-played').width).toBe(`${(TIME / DURATION) * 100}%`);
    expect(screen.getByTestId('seek-bar-thumb')).toBeTruthy();
    expect(ICON_INSET).toBe((layout.buttonHeight - layout.player.icon) / 2);
    const row = flat('player-controls');
    expect(row).toMatchObject({ flexDirection: 'row', height: ux(layout.buttonHeight), marginStart: -ux(ICON_INSET) });
    for (const id of ['player-play', 'player-tracks', 'player-next']) {
      expect(faceOf(id).height).toBe(ux(layout.buttonHeight));
    }
    expect(faceOf('player-play').width).toBe(ux(layout.buttonHeight));
  });

  it('le temps restant ne passe jamais sous zéro et la barre reste bornée', () => {
    renderOverlay({ currentTime: DURATION + 30 });
    expect(screen.getByTestId('player-remaining')).toHaveTextContent('−0:00');
    expect(flat('seek-bar-played').width).toBe('100%');
  });
});

describe('commandes du lecteur : boutons et focus', () => {
  it.each([
    [true, copy.player.play],
    [false, copy.player.pause],
  ])('pause=%s : un bouton-icône nommé %s, au repos sans fond de pilule', (paused, name) => {
    renderOverlay({ paused, onTracks: undefined, onNext: undefined });
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.queryByText(name)).toBeNull();
    expect(focused('player-play')).toBe(false);
  });

  it('la barre a le focus par défaut, curseur visible, OK bascule la lecture', () => {
    const { onPlayPause } = renderOverlay();
    expect(screen.getByTestId('seek-bar-thumb')).toBeTruthy();
    expect(focused('player-play')).toBe(false);
    press(SupportedKeys.Enter);
    expect(onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('Bas va à la rangée, Droite et Gauche passent d’un bouton à l’autre, Haut revient à la barre', () => {
    const { onTracks, onNext, onPlayPause } = renderOverlay({ nextTitle: 'Le témoin' });
    expect(screen.getByText(copy.player.tracks)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.player.skip.nextName('Le témoin') })).toBeTruthy();
    expect(faceOf('player-tracks').backgroundColor).toBe('transparent');
    press(SupportedKeys.Down);
    expect(screen.queryByTestId('seek-bar-thumb')).toBeNull();
    expect(focused('player-play')).toBe(true);
    press(SupportedKeys.Right);
    expect(focused('player-tracks')).toBe(true);
    expect(focused('player-play')).toBe(false);
    expect(screen.getByText(copy.player.tracks)).toHaveStyle({ color: colors.onFocusFill });
    press(SupportedKeys.Enter);
    expect(onTracks).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Right);
    expect(focused('player-next')).toBe(true);
    press(SupportedKeys.Enter);
    expect(onNext).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Left);
    press(SupportedKeys.Left);
    expect(focused('player-play')).toBe(true);
    press(SupportedKeys.Enter);
    expect(onPlayPause).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Up);
    expect(screen.getByTestId('seek-bar-thumb')).toBeTruthy();
    expect(focused('player-play')).toBe(false);
  });

  it('la zone de focus suit la barre et la rangée, et revient à la barre au masquage', () => {
    const focusZoneRef = { current: 'bar' as 'bar' | 'row' };
    const { rerender } = renderOverlay({ focusZoneRef });
    expect(focusZoneRef.current).toBe('bar');
    press(SupportedKeys.Down);
    expect(focusZoneRef.current).toBe('row');
    press(SupportedKeys.Right);
    expect(focusZoneRef.current).toBe('row');
    press(SupportedKeys.Up);
    expect(focusZoneRef.current).toBe('bar');
    press(SupportedKeys.Down);
    rerender({ visible: false });
    expect(focusZoneRef.current).toBe('bar');
  });

  it('une recherche en cours masque les commandes sans fondu', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const { rerender } = renderOverlay();
    rerender({ visible: false, instant: true });
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, duration: 0 }));
    timing.mockRestore();
  });

  it('Retour reste la sortie, et le lecteur d’écran garde une action Quitter sur les commandes', () => {
    const { onExit } = renderOverlay();
    const root = screen.getByTestId('video-overlay');
    expect(root.props.accessibilityActions).toEqual([{ name: 'escape', label: copy.player.exit }]);
    fireEvent(root, 'accessibilityAction', { nativeEvent: { actionName: 'escape' } });
    expect(onExit).toHaveBeenCalledTimes(1);
    fireEvent(root, 'accessibilityEscape');
    expect(onExit).toHaveBeenCalledTimes(2);
  });
});

describe('commandes du lecteur : apparition et disparition', () => {
  it('fondu par l’opacité seule, avec le pilote natif, 200 ms à l’apparition et 400 ms à la disparition', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const { rerender } = renderOverlay();
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: motion.player.fadeInMs, useNativeDriver: true }),
    );
    rerender({ visible: false });
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, duration: motion.player.fadeOutMs, useNativeDriver: true }),
    );
    timing.mockRestore();
  });

  it('mouvement réduit : fondu court dans les deux sens', () => {
    expect(overlayFadeMs(true, true)).toBe(motion.reduced.crossfadeMs);
    expect(overlayFadeMs(false, true)).toBe(motion.reduced.crossfadeMs);
    expect(overlayFadeMs(true, false)).toBe(motion.player.fadeInMs);
    expect(overlayFadeMs(false, false)).toBe(motion.player.fadeOutMs);
  });

  it('masquées : plus aucun bouton tout de suite, le dessin reste le temps du fondu puis tout est retiré', () => {
    const { rerender } = renderOverlay();
    press(SupportedKeys.Down);
    press(SupportedKeys.Right);
    rerender({ visible: false });
    expect(screen.queryByTestId('video-overlay')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const fading = screen.getByTestId('video-overlay-sortie', HIDDEN);
    expect(fading.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(fading.props.pointerEvents).toBe('none');
    expect(screen.getByText(copy.player.tracks, HIDDEN)).toHaveStyle({ color: colors.onFocusFill });
    elapse(motion.player.fadeOutMs - 1);
    expect(screen.getByTestId('video-overlay-sortie', HIDDEN)).toBeTruthy();
    elapse(1);
    expect(screen.queryByTestId('video-overlay-sortie', HIDDEN)).toBeNull();
  });

  it('réaffichées pendant le fondu : les boutons reviennent, focus sur Lecture/Pause', () => {
    const { rerender } = renderOverlay();
    press(SupportedKeys.Down);
    rerender({ visible: false });
    elapse(motion.player.fadeOutMs / 2);
    rerender({ visible: true });
    elapse(motion.player.fadeOutMs);
    expect(screen.getByTestId('video-overlay')).toBeTruthy();
    press(SupportedKeys.Down);
    expect(focused('player-play')).toBe(true);
  });
});

describe('chapitres', () => {
  const chapters = [
    { startMs: 0, title: 'Chapter 1' },
    { startMs: 1350000, title: 'La traque' },
    { startMs: 2700000, title: '00:45:00.000' },
    { startMs: DURATION * 1000, title: 'Fin' },
  ];
  const marks = () => screen.queryAllByTestId('seek-bar-chapter').map((mark) => StyleSheet.flatten(mark.props.style));

  it('une marque au début de chaque chapitre, sauf aux deux bouts de la barre', () => {
    renderOverlay({ chapters });
    expect(marks().map((style) => style.left)).toEqual(['25%', '50%']);
  });

  it('nomme le chapitre en cours, « Chapitre N » quand le titre est générique', () => {
    const { rerender } = renderOverlay({ chapters });
    expect(screen.getByTestId('player-chapter')).toHaveTextContent('La traque');
    rerender({ chapters, currentTime: 10 });
    expect(screen.getByTestId('player-chapter')).toHaveTextContent('Chapitre 1');
    rerender({ chapters, currentTime: 2700 });
    expect(screen.getByTestId('player-chapter')).toHaveTextContent('Chapitre 3');
  });

  it('le défilement montre le chapitre de l’heure visée', () => {
    render(<ScrubOverlay targetTime={1400} duration={DURATION} title="Neige" chapters={chapters} />);
    expect(screen.getByTestId('player-chapter')).toHaveTextContent('La traque');
    expect(marks()).toHaveLength(2);
  });

  it('sans chapitre, ou un seul, ni marque ni nom', () => {
    const { rerender } = renderOverlay();
    expect(screen.queryByTestId('player-chapter')).toBeNull();
    rerender({ chapters: chapters.slice(0, 1) });
    expect(screen.queryByTestId('player-chapter')).toBeNull();
    expect(marks()).toHaveLength(0);
  });
});

describe('défilement', () => {
  it('même barre au même endroit, curseur visible, heure visée à gauche et reste à droite', () => {
    render(<ScrubOverlay targetTime={2492} duration={DURATION} title="Neige" />);
    expect(screen.getByTestId('seek-bar-thumb')).toBeTruthy();
    expect(screen.getByTestId('scrub-time')).toHaveTextContent('41:32');
    expect(screen.getByTestId('player-remaining')).toHaveTextContent('−48:28');
    expect(screen.getByText('Neige')).toBeTruthy();
    expect(flat('scrub-overlay').backgroundColor).toBeUndefined();
    expect(flat('scrub-bottom')).toMatchObject({ start: ux(layout.content.x), bottom: ux(layout.content.y) });
  });
});

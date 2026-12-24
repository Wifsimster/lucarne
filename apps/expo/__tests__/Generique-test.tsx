import React from 'react';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { colors, motion } from '@lucarne/shared-ui';
import type { PlexItem, PlexMarker } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import SkipPrompt from '@lucarne/shared-ui/src/components/player/SkipPrompt';
import {
  createSkipPrompt,
  kindOf,
  SKIP_HIDDEN,
  type SkipView,
} from '@lucarne/shared-ui/src/components/player/skipPrompt';
import { expectMicroCopyOf, stringsOf } from '../test-support/microCopy';
import { expectFocused, press, SupportedKeys } from '../test-support/remote';

jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  ...jest.requireActual('@lucarne/shared-ui/src/plex/PlexProvider'),
  usePlex: jest.fn(() => ({ api: null })),
}));

const intro: PlexMarker = { type: 'intro', startMs: 10000, endMs: 56000 };
const credits: PlexMarker = { type: 'credits', startMs: 2400000, endMs: 2500000 };
const midCredits: PlexMarker = { type: 'credits', startMs: 1000000, endMs: 1100000 };

function harness(options: { idleMs?: number; countdownS?: number; autoSkip?: () => boolean } = {}) {
  const views: SkipView[] = [];
  const onNext = jest.fn();
  const onSkip = jest.fn();
  const prompt = createSkipPrompt({ onChange: (view) => views.push(view), onNext, onSkip, ...options });
  return { prompt, views, onNext, onSkip, last: () => prompt.view() };
}

const elapse = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('fenêtre du bouton Passer le générique', () => {
  it('apparaît à start, reste jusqu’à end − 1, disparaît à end', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], intro.startMs - 1, false);
    expect(last().visible).toBe(false);
    expect(last().marker).toBeNull();
    prompt.sync([intro], intro.startMs, false);
    expect(last().visible).toBe(true);
    expect(last().marker).toBe(intro);
    prompt.sync([intro], intro.endMs - 1, false);
    expect(last().visible).toBe(true);
    prompt.sync([intro], intro.endMs, false);
    expect(last()).toEqual(SKIP_HIDDEN);
  });

  it('sans marqueur, ou avec des marqueurs invalides écartés, aucun bouton', () => {
    const { prompt, views, last } = harness();
    prompt.sync([], 20000, false);
    prompt.sync(undefined, 20000, true);
    expect(last()).toEqual(SKIP_HIDDEN);
    expect(views).toHaveLength(0);
  });

  it('un marqueur d’intro donne un bouton Passer le générique, sans décompte', () => {
    const { prompt, last } = harness();
    prompt.sync([intro, credits], 20000, true);
    expect(last().kind).toBe('intro');
    expect(last().countdownS).toBeNull();
    elapse(30000);
    expect(prompt.runningCountdown()).toBe(false);
  });

  it('le bouton revient après un saut en arrière dans la fenêtre', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    prompt.sync([intro], 60000, false);
    expect(last().visible).toBe(false);
    prompt.sync([intro], 15000, false);
    expect(last().visible).toBe(true);
  });
});

describe('passage automatique sur un épisode', () => {
  const episode = () => true;

  it('intro : décompte de 5 s puis saut, sans appui', () => {
    const { prompt, onSkip, last } = harness({ autoSkip: episode });
    act(() => prompt.sync([intro], intro.startMs, true));
    expect(last()).toMatchObject({ kind: 'intro', countdownS: 5, countdownTotalS: 5 });
    elapse(4000);
    expect(last().countdownS).toBe(1);
    expect(onSkip).not.toHaveBeenCalled();
    elapse(1000);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(last().countdownS).toBeNull();
  });

  it('générique au milieu de l’épisode : passé seul aussi', () => {
    const { prompt, onSkip, onNext } = harness({ autoSkip: episode });
    act(() => prompt.sync([midCredits, credits], midCredits.startMs, true));
    elapse(5000);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('une touche annule le décompte, il ne repart pas pour le même marqueur', () => {
    const { prompt, onSkip, last } = harness({ autoSkip: episode });
    act(() => prompt.sync([intro], intro.startMs, true));
    act(() => {
      prompt.key(SupportedKeys.Left);
    });
    expect(last().countdownS).toBeNull();
    act(() => prompt.sync([intro], intro.startMs + 2000, true));
    elapse(10000);
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('décompte raccourci quand il reste moins de 5 s, aucun sous 2 s', () => {
    const short = harness({ autoSkip: episode });
    act(() => short.prompt.sync([intro], intro.endMs - 3500, true));
    expect(short.last().countdownS).toBe(2);
    const tiny = harness({ autoSkip: episode });
    act(() => tiny.prompt.sync([intro], intro.endMs - 1500, true));
    expect(tiny.last().countdownS).toBeNull();
  });

  it('film : aucun passage automatique', () => {
    const { prompt, onSkip, last } = harness({ autoSkip: () => false });
    act(() => prompt.sync([intro], intro.startMs, false));
    expect(last().countdownS).toBeNull();
    elapse(10000);
    expect(onSkip).not.toHaveBeenCalled();
  });
});

describe('disparition après 5 s sans appui', () => {
  it('s’efface à idleMs et pas avant', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    elapse(motion.skip.idleMs - 1);
    expect(last().visible).toBe(true);
    elapse(1);
    expect(last().visible).toBe(false);
    expect(last().marker).toBe(intro);
  });

  it('un appui repousse la disparition', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    elapse(4000);
    expect(prompt.key(SupportedKeys.Right)).toBe(false);
    elapse(4000);
    expect(last().visible).toBe(true);
    elapse(1000);
    expect(last().visible).toBe(false);
  });

  it('une touche dans la fenêtre le fait revenir', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    elapse(motion.skip.idleMs);
    expect(last().visible).toBe(false);
    expect(prompt.key(SupportedKeys.Right)).toBe(false);
    expect(last().visible).toBe(true);
    elapse(motion.skip.idleMs);
    expect(last().visible).toBe(false);
    expect(prompt.key(SupportedKeys.Enter)).toBe(true);
    expect(last().visible).toBe(true);
    expect(prompt.key(SupportedKeys.PlayPause)).toBe(false);
  });

  it('caché : une flèche ou Lecture/Pause montre le bouton et reste pour le lecteur, OK ne fait que le montrer', () => {
    for (const [key, swallowed] of [
      [SupportedKeys.Left, false],
      [SupportedKeys.PlayPause, false],
      [SupportedKeys.Enter, true],
    ] as const) {
      const { prompt, last } = harness();
      prompt.sync([intro], 20000, false);
      elapse(motion.skip.idleMs);
      expect(prompt.key(key)).toBe(swallowed);
      expect(last().visible).toBe(true);
    }
  });

  it('dismiss cache le bouton et annule le décompte', () => {
    const { prompt, last, onNext } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.dismiss();
    expect(last().visible).toBe(false);
    expect(last().countdownS).toBeNull();
    elapse(20000);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('hors de la fenêtre, une touche ne le fait pas revenir', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    elapse(motion.skip.idleMs);
    prompt.sync([intro], 60000, false);
    expect(prompt.key(SupportedKeys.Right)).toBe(false);
    expect(last().visible).toBe(false);
    expect(last().marker).toBeNull();
  });

  it('OK sur le bouton visible est avalé pour que le lecteur ne le traite pas, sans rien annuler', () => {
    const { prompt, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    expect(prompt.key(SupportedKeys.Enter)).toBe(true);
    expect(last().countdownS).toBe(motion.skip.countdownS);
  });

  it('Gauche, Droite et les autres touches restent pour le lecteur quand le bouton est visible', () => {
    const { prompt } = harness();
    prompt.sync([intro], 20000, false);
    for (const key of [SupportedKeys.Left, SupportedKeys.Right, SupportedKeys.PlayPause, SupportedKeys.FastForward]) {
      expect(prompt.key(key)).toBe(false);
    }
  });
});

describe('épisode suivant et compte à rebours', () => {
  it('décompte de 10 s puis lance l’épisode suivant une seule fois', () => {
    const { prompt, onNext, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    expect(last().kind).toBe('next');
    expect(last().countdownS).toBe(10);
    elapse(2000);
    expect(last().countdownS).toBe(8);
    elapse(7999);
    expect(onNext).not.toHaveBeenCalled();
    elapse(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    elapse(30000);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('le bouton ne s’efface pas pendant le compte à rebours', () => {
    const { prompt, last } = harness({ countdownS: 30 });
    prompt.sync([credits], credits.startMs, true);
    elapse(25000);
    expect(last().visible).toBe(true);
  });

  it.each([SupportedKeys.Left, SupportedKeys.Right, SupportedKeys.Up, SupportedKeys.Down, SupportedKeys.PlayPause])(
    'la touche %s annule le compte à rebours : le bouton reste, sans décompte',
    (key) => {
      const { prompt, onNext, last } = harness();
      prompt.sync([credits], credits.startMs, true);
      elapse(3000);
      expect(prompt.key(key)).toBe(false);
      expect(last().countdownS).toBeNull();
      expect(last().visible).toBe(true);
      expect(last().kind).toBe('next');
      elapse(20000);
      expect(onNext).not.toHaveBeenCalled();
    },
  );

  it('après l’annulation, le bouton suit la règle des 5 s', () => {
    const { prompt, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.key(SupportedKeys.Right);
    elapse(motion.skip.idleMs - 1);
    expect(last().visible).toBe(true);
    elapse(1);
    expect(last().visible).toBe(false);
  });

  it('le décompte annulé ne repart pas quand la position avance ou que l’épisode suivant se résout', () => {
    const { prompt, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.key(SupportedKeys.Right);
    prompt.sync([credits], credits.startMs + 1000, true);
    prompt.sync([credits], credits.startMs + 2000, false);
    prompt.sync([credits], credits.startMs + 3000, true);
    expect(last().countdownS).toBeNull();
    expect(prompt.runningCountdown()).toBe(false);
  });

  it('un épisode suivant résolu pendant le générique lance le décompte', () => {
    const { prompt, last, onNext } = harness();
    prompt.sync([credits], credits.startMs, false);
    expect(last().kind).toBe('credits');
    expect(last().countdownS).toBeNull();
    prompt.sync([credits], credits.startMs + 500, true);
    expect(last().kind).toBe('next');
    expect(last().countdownS).toBe(10);
    elapse(10000);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('sans épisode suivant (film, dernier épisode), pas de décompte', () => {
    const { prompt, last, onNext } = harness();
    prompt.sync([credits], credits.startMs, false);
    expect(last().kind).toBe('credits');
    expect(last().countdownS).toBeNull();
    elapse(motion.skip.countdownS * 1000 * 2);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('seul le dernier générique de fin lance le décompte', () => {
    const markers = [midCredits, credits];
    const { prompt, last } = harness();
    prompt.sync(markers, midCredits.startMs, true);
    expect(last().kind).toBe('credits');
    expect(last().countdownS).toBeNull();
    prompt.sync(markers, credits.startMs, true);
    expect(last().kind).toBe('next');
    expect(kindOf(markers, midCredits, true)).toBe('credits');
    expect(kindOf(markers, credits, true)).toBe('next');
    expect(kindOf(markers, intro, true)).toBe('intro');
  });

  it('sortir de la fenêtre pendant le décompte l’arrête', () => {
    const { prompt, onNext, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    elapse(4000);
    prompt.sync([credits], credits.startMs - 60000, true);
    expect(last()).toEqual(SKIP_HIDDEN);
    elapse(20000);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('le décompte repart de dix en revenant dans la fenêtre', () => {
    const { prompt, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.key(SupportedKeys.Right);
    prompt.sync([credits], credits.startMs - 60000, true);
    prompt.sync([credits], credits.startMs, true);
    expect(last().countdownS).toBe(10);
  });

  it('dispose arrête les minuteries', () => {
    const { prompt, onNext } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.dispose();
    elapse(20000);
    expect(onNext).not.toHaveBeenCalled();
  });
});

describe('Retour', () => {
  it('cache le bouton et annule le décompte, une seule fois', () => {
    const { prompt, onNext, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    elapse(3000);
    expect(prompt.back()).toBe(true);
    expect(last().visible).toBe(false);
    expect(last().countdownS).toBeNull();
    expect(prompt.back()).toBe(false);
    elapse(20000);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('sans bouton visible, Retour est laissé au lecteur', () => {
    const { prompt } = harness();
    expect(prompt.back()).toBe(false);
    prompt.sync([intro], 20000, false);
    elapse(motion.skip.idleMs);
    expect(prompt.back()).toBe(false);
  });

  it('la touche Retour elle-même ne le fait pas revenir', () => {
    const { prompt, last } = harness();
    prompt.sync([intro], 20000, false);
    prompt.back();
    expect(prompt.key(SupportedKeys.Back)).toBe(false);
    expect(last().visible).toBe(false);
  });

  it('une autre touche, dans la fenêtre, le fait revenir après Retour, sans décompte', () => {
    const { prompt, last } = harness();
    prompt.sync([credits], credits.startMs, true);
    prompt.back();
    expect(prompt.key(SupportedKeys.Right)).toBe(false);
    expect(last().visible).toBe(true);
    expect(last().countdownS).toBeNull();
  });
});

const next = (index: number | null = 5): PlexItem =>
  ({ ratingKey: 'n', type: 'episode', title: 'Titre suivant', index, thumb: null, media: [] }) as unknown as PlexItem;

const viewOf = (marker: PlexMarker, kind: SkipView['kind'], countdownS: number | null, visible = true): SkipView => ({
  marker,
  kind,
  visible,
  countdownS,
  countdownTotalS: countdownS === null ? null : 10,
});

describe('panneau Passer le générique', () => {
  const onSelect = jest.fn();
  beforeEach(() => onSelect.mockClear());

  const renderPrompt = (view: SkipView, positionMs: number, nextEpisode: PlexItem | null = null) =>
    render(
      <SpatialNavigationRoot>
        <SkipPrompt view={view} positionMs={positionMs} durationMs={2700000} next={nextEpisode} onSelect={onSelect} />
      </SpatialNavigationRoot>,
    );

  it('générique de début : « Générique · encore 46 s » et un seul bouton, qui a le focus dès l’apparition', () => {
    renderPrompt(viewOf(intro, 'intro', null), 10000);
    expect(screen.getByText('Générique · encore 46 s')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Passer le générique' })).toBeTruthy();
    expectFocused('Passer le générique');
  });

  it('épisode : décompte du passage automatique, barre et bouton gardés', () => {
    renderPrompt({ ...viewOf(intro, 'intro', 3), countdownTotalS: 5 }, 10000);
    expect(screen.getByText('Générique passé dans 3 s')).toBeTruthy();
    expect(screen.getByTestId('skip-countdown')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Passer le générique' })).toBeTruthy();
  });

  it('OK sur le bouton appelle onSelect une seule fois', () => {
    renderPrompt(viewOf(intro, 'intro', null), 10000);
    press(SupportedKeys.Enter);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('le temps restant suit la position', () => {
    renderPrompt(viewOf(intro, 'intro', null), 50500);
    expect(screen.getByText('Générique · encore 6 s')).toBeTruthy();
  });

  it('générique de fin avec suite : décompte, numéro et titre, barre de décompte, nom lu avec le titre', () => {
    renderPrompt(viewOf(credits, 'next', 8), credits.startMs, next());
    expect(screen.getByText('Épisode suivant · dans 8 s')).toBeTruthy();
    expect(screen.getByText('5 · Titre suivant')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Épisode suivant, Titre suivant' })).toBeTruthy();
    expect(screen.getByTestId('skip-countdown')).toBeTruthy();
    expect(screen.getByTestId('skip-next-thumb')).toBeTruthy();
    expectFocused('Épisode suivant');
  });

  it('barre de décompte sans transformOrigin : translateX dans une piste qui rogne, jamais de scaleX', () => {
    renderPrompt(viewOf(credits, 'next', 8), credits.startMs, next());
    const track = screen.getByTestId('skip-countdown');
    const opacityOf = () =>
      Number(
        JSON.parse(
          JSON.stringify(StyleSheet.flatten(within(track).UNSAFE_getAllByType(Animated.View)[0].props.style).opacity),
        ),
      );
    expect(opacityOf()).toBe(0);
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 400, height: 4 } } });
    expect(opacityOf()).toBe(1);
    expect(StyleSheet.flatten(track.props.style).overflow).toBe('hidden');
    const fill = StyleSheet.flatten(within(track).UNSAFE_getAllByType(Animated.View)[0].props.style);
    expect(fill.transformOrigin).toBeUndefined();
    expect(fill.transform).toHaveLength(1);
    expect(fill.transform[0]).not.toHaveProperty('scaleX');
    const x = Number(JSON.parse(JSON.stringify(fill.transform[0].translateX)));
    expect(x).toBeGreaterThanOrEqual(-400);
    expect(x).toBeLessThanOrEqual(0);
  });

  it('décompte annulé : le bouton reste, sans barre ni « dans N s »', () => {
    renderPrompt(viewOf(credits, 'next', null), credits.startMs, next());
    expect(screen.queryByTestId('skip-countdown')).toBeNull();
    expect(screen.queryByText(/dans/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Épisode suivant, Titre suivant' })).toBeTruthy();
  });

  it('générique de fin sans suite : Passer le générique, pas de vignette ni de décompte', () => {
    renderPrompt(viewOf(credits, 'credits', null), credits.startMs);
    expect(screen.getByRole('button', { name: 'Passer le générique' })).toBeTruthy();
    expect(screen.queryByTestId('skip-countdown')).toBeNull();
    expect(screen.queryByTestId('skip-next-thumb')).toBeNull();
  });

  it('n’affiche rien tant que le bouton est caché', () => {
    renderPrompt(SKIP_HIDDEN, 0);
    expect(screen.queryByTestId('skip-prompt')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('s’efface en fondu puis retire le bouton, qui rend le focus au lecteur', () => {
    const { rerender } = renderPrompt(viewOf(intro, 'intro', null), 10000);
    rerender(
      <SpatialNavigationRoot>
        <SkipPrompt
          view={viewOf(intro, 'intro', null, false)}
          positionMs={10000}
          durationMs={2700000}
          next={null}
          onSelect={onSelect}
        />
      </SpatialNavigationRoot>,
    );
    elapse(motion.skip.fadeMs + 50);
    expect(screen.queryByTestId('skip-prompt')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('le focus utilise les couleurs du jeton de focus', () => {
    renderPrompt(viewOf(intro, 'intro', null), 10000);
    expect(screen.getByText('Passer le générique')).toHaveStyle({ color: colors.onFocusFill });
  });
});

describe('micro-copie du lecteur', () => {
  it('ni vouvoiement, ni anglais, ni point d’exclamation', () => {
    const skip = copy.player.skip;
    expectMicroCopyOf([
      ...stringsOf(skip),
      skip.remaining(46),
      skip.remaining(0),
      skip.nextIn(8),
      skip.nextName('Titre suivant'),
    ]);
  });

  it('reprend les libellés du ticket', () => {
    expect(copy.player.skip.intro).toBe('Passer le générique');
    expect(copy.player.skip.next).toBe('Épisode suivant');
    expect(copy.player.skip.remaining(46)).toBe('Générique · encore 46 s');
    expect(copy.player.skip.nextIn(8)).toBe('Épisode suivant · dans 8 s');
  });

  it('les jetons de mouvement sont ceux du ticket', () => {
    expect(motion.skip.fadeMs).toBe(250);
    expect(motion.skip.idleMs).toBe(5000);
    expect(motion.skip.countdownS).toBe(10);
  });
});

describe('useNextEpisode', () => {
  const { useNextEpisode } = jest.requireActual('@lucarne/shared-ui/src/hooks/useNextEpisode');
  const { usePlex } = jest.requireMock('@lucarne/shared-ui/src/plex/PlexProvider');
  const episode = (ratingKey: string, withCredits = true): PlexItem =>
    ({
      ratingKey,
      type: 'episode',
      title: 'A',
      index: 1,
      markers: withCredits ? [credits] : [],
      media: [],
    }) as unknown as PlexItem;

  const flush = () => act(async () => {});

  it('demande l’épisode suivant une fois, et le garde quand l’élément disparaît pendant un redémarrage', async () => {
    const api = { nextEpisode: jest.fn(async () => next()) };
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const mocked = jest.fn(() => ({ api }));
    usePlex.mockImplementation(mocked);
    const { result, rerender } = renderHook(({ item }: { item: PlexItem | null }) => useNextEpisode(item), {
      initialProps: { item: episode('1') as PlexItem | null },
    });
    await flush();
    expect(result.current?.ratingKey).toBe('n');
    rerender({ item: null });
    rerender({ item: episode('1') });
    await flush();
    expect(api.nextEpisode).toHaveBeenCalledTimes(1);
    expect(result.current?.ratingKey).toBe('n');
  });

  it('demande aussi l’épisode suivant sans credits, pour le bouton des commandes, mais rien pour un film', async () => {
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const api = { nextEpisode: jest.fn(async () => next()) };
    usePlex.mockImplementation(() => ({ api }));
    const { result } = renderHook(() => useNextEpisode(episode('2', false)));
    renderHook(() => useNextEpisode({ ...episode('3'), type: 'movie' } as PlexItem));
    await flush();
    expect(api.nextEpisode).toHaveBeenCalledTimes(1);
    expect(result.current?.ratingKey).toBe('n');
  });

  it('reste à null quand la recherche échoue', async () => {
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    const api = { nextEpisode: jest.fn(async () => Promise.reject(new Error('hors ligne'))) };
    usePlex.mockImplementation(() => ({ api }));
    const { result } = renderHook(() => useNextEpisode(episode('4')));
    await flush();
    expect(result.current).toBeNull();
  });
});

import React from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityProvider, motion, type SystemAccessibility } from '@lucarne/shared-ui';
import FadeIn from '@lucarne/shared-ui/src/components/FadeIn';
import PlexImage from '@lucarne/shared-ui/src/components/PlexImage';
import RevealBar from '@lucarne/shared-ui/src/components/RevealBar';
import Rise, { riseDelayMs } from '@lucarne/shared-ui/src/components/Rise';
import SheetPresence, { sheetTiming } from '@lucarne/shared-ui/src/components/SheetPresence';
import { screenTransitions } from '@lucarne/shared-ui/src/navigation/transitions';
import { PlexContext, type PlexContextValue } from '@lucarne/shared-ui/src/plex/PlexProvider';
import { scrollDurationFor } from '@lucarne/shared-ui/src/utils/scrollMotion';

const plex = {
  api: { target: { uri: 'https://nas.test', token: 'jeton-factice' } },
  badges: null,
} as unknown as PlexContextValue;

const system = (reduceMotion: boolean): SystemAccessibility => ({
  reduceMotion: async () => reduceMotion,
  highContrast: async () => false,
});

interface Started {
  toValue: number;
  duration: number;
  delay: number;
}

let timings: Started[];

beforeEach(() => {
  jest.useFakeTimers();
  timings = [];
  const real = Animated.timing;
  jest.spyOn(Animated, 'timing').mockImplementation(((
    value: Animated.Value,
    config: Animated.TimingAnimationConfig,
  ) => {
    timings.push({
      toValue: config.toValue as number,
      duration: config.duration as number,
      delay: (config.delay as number | undefined) ?? 0,
    });
    return real(value, config);
  }) as typeof Animated.timing);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function within(reduceMotion: boolean, ui: React.ReactElement, keep = false) {
  render(
    <AccessibilityProvider system={system(reduceMotion)}>
      <PlexContext.Provider value={plex}>{ui}</PlexContext.Provider>
    </AccessibilityProvider>,
  );
  await act(async () => {});
  if (!keep) timings.length = 0;
}

describe('images : fondu à l’arrivée (N1.5)', () => {
  const image = <PlexImage path="/p/1" width={100} height={150} lateFade testID="affiche" />;

  it('image immédiate (cache, disque) : aucune animation', async () => {
    await within(false, image);
    jest.advanceTimersByTime(motion.image.minLateMs);
    fireEvent(screen.getByTestId('affiche'), 'load');
    await act(async () => {});
    expect(timings).toHaveLength(0);
  });

  it('image tardive : un seul timing de 150 ms, créé au chargement', async () => {
    await within(false, image);
    jest.advanceTimersByTime(motion.image.minLateMs + 1);
    fireEvent(screen.getByTestId('affiche'), 'load');
    await act(async () => {});
    expect(timings).toEqual([{ toValue: 1, duration: motion.image.fadeMs, delay: 0 }]);
    jest.advanceTimersByTime(1000);
    expect(timings).toHaveLength(1);
  });

  it('mouvement réduit : 120 ms', async () => {
    await within(true, image);
    jest.advanceTimersByTime(motion.image.minLateMs + 1);
    fireEvent(screen.getByTestId('affiche'), 'load');
    await act(async () => {});
    expect(timings).toEqual([{ toValue: 1, duration: motion.reduced.crossfadeMs, delay: 0 }]);
  });

  it('toujours le même élément natif : opacité 0 au montage puis animée, jamais d’échange Image/Animated.Image', async () => {
    await within(false, image);
    const before = screen.getByTestId('affiche');
    expect(StyleSheet.flatten(before.props.style).opacity).toBeDefined();
    jest.advanceTimersByTime(motion.image.minLateMs + 1);
    fireEvent(before, 'load');
    await act(async () => {});
    const after = screen.getByTestId('affiche');
    expect(after.type).toBe(before.type);
    expect(after).toBe(before);
  });

  it('image en cache : visible tout de suite au chargement, sans timing', async () => {
    await within(false, image);
    fireEvent(screen.getByTestId('affiche'), 'load');
    await act(async () => {});
    expect(timings).toHaveLength(0);
    expect(Number(StyleSheet.flatten(screen.getByTestId('affiche').props.style).opacity)).toBe(1);
  });

  it('cellule recyclée : la source change, l’horloge repart, une image en cache ne fond pas', async () => {
    const plexWith = (path: string) => (
      <AccessibilityProvider system={system(false)}>
        <PlexContext.Provider value={plex}>
          <PlexImage path={path} width={100} height={150} lateFade testID="affiche" />
        </PlexContext.Provider>
      </AccessibilityProvider>
    );
    const view = render(plexWith('/p/1'));
    await act(async () => {});
    jest.advanceTimersByTime(motion.image.minLateMs * 10);
    view.rerender(plexWith('/p/2'));
    await act(async () => {});
    timings.length = 0;
    fireEvent(screen.getByTestId('affiche'), 'load');
    await act(async () => {});
    expect(timings).toHaveLength(0);
  });

  it('sans lateFade (fonds, matériau) : aucune animation de ce genre', async () => {
    await within(false, <PlexImage path="/p/1" width={100} height={150} testID="fond" />);
    jest.advanceTimersByTime(motion.image.minLateMs * 5);
    fireEvent(screen.getByTestId('fond'), 'load');
    await act(async () => {});
    expect(timings).toHaveLength(0);
  });

  it('squelette vers contenu : fondu de motion.screen, une fois, et rien quand le contenu est déjà là', async () => {
    await within(false, <FadeIn animate>{<Text>contenu</Text>}</FadeIn>, true);
    expect(timings).toEqual([{ toValue: 1, duration: motion.screen.durationMs, delay: 0 }]);
    screen.unmount();
    timings.length = 0;
    await within(false, <FadeIn animate={false}>{<Text>contenu</Text>}</FadeIn>, true);
    expect(timings).toHaveLength(0);
  });
});

describe('transitions d’écran (N1.6)', () => {
  it('fiche et réglages en fondu de 220 ms, lecteur sans animation', () => {
    const options = screenTransitions(false);
    expect(options.Detail).toEqual({ animation: 'fade', animationDuration: 220 });
    expect(options.Settings).toEqual({ animation: 'fade', animationDuration: 220 });
    expect(options.Player).toEqual({ animation: 'none' });
  });

  it('mouvement réduit : fondu de 120 ms, le lecteur reste sans animation', () => {
    const options = screenTransitions(true);
    expect(options.Detail.animationDuration).toBe(motion.reduced.crossfadeMs);
    expect(options.Player.animation).toBe('none');
  });

  it('la fiche arrive par étages : 0, 60 et 120 ms, 220 ms chacun', async () => {
    await within(
      false,
      <>
        <Rise stage={0}>
          <Text>titre</Text>
        </Rise>
        <Rise stage={1}>
          <Text>boutons</Text>
        </Rise>
        <Rise stage={2}>
          <Text>rangée</Text>
        </Rise>
      </>,
      true,
    );
    expect(timings.map((timing) => timing.delay)).toEqual([0, 60, 120]);
    expect(timings.every((timing) => timing.duration === motion.screen.durationMs)).toBe(true);
    expect(motion.screen.stagger * 2 + motion.screen.durationMs).toBeLessThan(400);
  });

  it('mouvement réduit : fondu de 120 ms, aucun décalage, aucun glissement', async () => {
    expect(riseDelayMs(2, true)).toBe(0);
    await within(
      true,
      <Rise stage={2}>
        <Text>rangée</Text>
      </Rise>,
      true,
    );
    expect(timings.at(-1)).toEqual({ toValue: 1, duration: motion.reduced.crossfadeMs, delay: 0 });
  });
});

describe('feuille : ouverture et fermeture (N1.7)', () => {
  function Sheet({ active }: { active?: boolean }) {
    return <Text testID="feuille">{active === false ? 'fermeture' : 'ouverte'}</Text>;
  }

  const view = (open: boolean) => (
    <AccessibilityProvider system={system(false)}>
      <SheetPresence>{open && <Sheet />}</SheetPresence>
    </AccessibilityProvider>
  );

  it('ouverture 250 ms, fermeture 150 ms : la feuille reste montée pendant la sortie, désactivée tout de suite', async () => {
    const view$ = render(view(true));
    await act(async () => {});
    expect(screen.getByTestId('feuille').props.children).toBe('ouverte');
    expect(timings.at(-1)).toEqual({ toValue: 1, duration: motion.panel.durationMs, delay: 0 });
    await act(async () => void jest.advanceTimersByTime(motion.panel.durationMs * 2));
    view$.rerender(view(false));
    await act(async () => {});
    expect(timings.at(-1)).toEqual({ toValue: 0, duration: motion.sheet.closeMs, delay: 0 });
    expect(screen.getByTestId('feuille').props.children).toBe('fermeture');
    await act(async () => void jest.advanceTimersByTime(motion.sheet.closeMs / 3));
    expect(screen.queryByTestId('feuille')).not.toBeNull();
    await act(async () => void jest.advanceTimersByTime(motion.sheet.closeMs));
    expect(screen.queryByTestId('feuille')).toBeNull();
  });

  it('valeurs : glissement 24 à l’ouverture, 12 à la fermeture, voile à 0,6 ; mouvement réduit 120 ms sans glissement', () => {
    expect(sheetTiming(false, false)).toMatchObject({ durationMs: 250, slide: 24 });
    expect(sheetTiming(false, true)).toMatchObject({ durationMs: 150, slide: 12 });
    expect(motion.sheet.dim).toBe(0.6);
    expect(sheetTiming(true, false)).toMatchObject({ durationMs: 120, slide: 0 });
    expect(sheetTiming(true, true)).toMatchObject({ durationMs: 120, slide: 0 });
  });
});

describe('barres de progression (N1.8)', () => {
  it('la fiche révèle la barre jusqu’à progressRatio en 450 ms après 250 ms, une fois', async () => {
    await within(false, <RevealBar ratio={0.4} width={500} style={{ height: 4 }} testID="barre" />, true);
    expect(timings).toEqual([{ toValue: 0.4, duration: motion.progress.revealMs, delay: motion.progress.delayMs }]);
  });

  it('mouvement réduit : la valeur finale tout de suite, aucun timing', async () => {
    await within(true, <RevealBar ratio={0.4} width={500} style={{ height: 4 }} testID="barre" />);
    await act(async () => {});
    expect(timings).toHaveLength(0);
  });
});

describe('barres sans transformOrigin (Vega)', () => {
  const translate = (id: string) => {
    const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(style.transformOrigin).toBeUndefined();
    expect(style.transform).toHaveLength(1);
    expect(style.transform[0]).not.toHaveProperty('scaleX');
    return Number(JSON.parse(JSON.stringify(style.transform[0].translateX)));
  };

  it('la barre de la fiche glisse depuis la gauche : translateX = (échelle − 1) × largeur connue, sans lecture de mise en page', async () => {
    await within(true, <RevealBar ratio={0.4} width={500} style={{ height: 4 }} testID="barre" />);
    expect(translate('barre')).toBeCloseTo(-300);
    expect(screen.getByTestId('barre').props.onLayout).toBeUndefined();
  });

  it('ratio 1 : décalage nul, ratio 0 : une largeur entière à gauche', async () => {
    await within(true, <RevealBar ratio={1} width={1000} style={{ height: 4 }} testID="barre" />);
    expect(translate('barre')).toBeCloseTo(0);
    screen.unmount();
    await within(true, <RevealBar ratio={0} width={1000} style={{ height: 4 }} testID="barre" />);
    expect(translate('barre')).toBeCloseTo(-1000);
  });
});

describe('mouvement réduit : étape → durée (N1.9)', () => {
  it.each([
    ['N1.1 prise et perte du focus', motion.reduced.focusDurationMs, 0],
    ['N1.3 défilement de la pile', scrollDurationFor(motion.stackScroll, true)(), 0],
    ['N1.3 défilement de la grille', scrollDurationFor(motion.gridScroll, true)(), 0],
    ['N1.3 défilement d’une rangée', scrollDurationFor(motion.rowScroll, true)(), 0],
    ['N1.4 fondu du texte du hero', motion.reduced.crossfadeMs, 120],
    ['N1.5 image tardive et contenu', motion.reduced.crossfadeMs, 120],
    ['N1.6 transition d’écran', screenTransitions(true).Detail.animationDuration, 120],
    ['N1.6 décalage des étages', riseDelayMs(2, true), 0],
    ['N1.7 fermeture de la feuille', sheetTiming(true, true).durationMs, 120],
    ['N1.7 glissement de la feuille', sheetTiming(true, true).slide, 0],
  ])('%s : %s ms', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });
});

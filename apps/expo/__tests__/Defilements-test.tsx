import React from 'react';
import { Animated, ScrollView } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import {
  SpatialNavigationRoot,
  SpatialNavigationScrollView,
  SpatialNavigationVirtualizedGrid,
} from 'react-tv-space-navigation';
import { AccessibilityProvider, motion, PlexProvider, type SystemAccessibility } from '@lucarne/shared-ui';
import MediaRow from '@lucarne/shared-ui/src/components/MediaRow';
import { LibraryContentView } from '@lucarne/shared-ui/src/screens/LibraryContent';
import { HomeContentView, type HomeData } from '@lucarne/shared-ui/src/screens/HomeContent';
import { focusPace } from '@lucarne/shared-ui/src/utils/focusPace';
import { scrollDurationFor } from '@lucarne/shared-ui/src/utils/scrollMotion';
import type { PlexItem } from '@lucarne/plex';
import { SupportedKeys, pressSettled as press } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const film = (key: string): PlexItem =>
  ({
    ratingKey: key,
    type: 'movie',
    title: `Film ${key}`,
    year: 2020,
    summary: '',
    duration: 6000000,
    viewOffset: null,
    viewCount: 0,
    thumb: null,
    art: null,
    genre: null,
    contentRating: null,
    index: null,
    parentIndex: null,
    grandparentTitle: null,
    grandparentArt: null,
    media: [],
  }) as unknown as PlexItem;

const films = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => film(`${prefix}${index}`));

const system = (reduceMotion: boolean): SystemAccessibility => ({
  reduceMotion: async () => reduceMotion,
  highContrast: async () => false,
});

beforeEach(() => {
  jest.useFakeTimers();
  focusPace.reset();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('durées de défilement (N1.3)', () => {
  it('prend la durée normale, la durée rapide pendant une rafale, et zéro avec le mouvement réduit', () => {
    const timing = motion.stackScroll;
    const normal = scrollDurationFor(timing, false);
    const reduced = scrollDurationFor(timing, true);
    expect(normal()).toBe(motion.stackScroll.durationMs);
    focusPace.note();
    jest.advanceTimersByTime(100);
    focusPace.note();
    expect(normal()).toBe(motion.stackScroll.fastMs);
    expect(reduced()).toBe(0);
    jest.advanceTimersByTime(motion.pace.settleMs);
    expect(normal()).toBe(motion.stackScroll.durationMs);
  });

  it('valeurs des jetons : pile 280 / 160, grille 220 / 110, rangée 240 / 120', () => {
    expect([motion.stackScroll.durationMs, motion.stackScroll.fastMs]).toEqual([280, 160]);
    expect([motion.gridScroll.durationMs, motion.gridScroll.fastMs]).toEqual([220, 110]);
    expect([motion.rowScroll.durationMs, motion.rowScroll.fastMs]).toEqual([240, 120]);
  });

  it('la pile de rangées de l’accueil reçoit une durée calculée au moment du défilement, courbe douce', async () => {
    const data: HomeData = { resume: films('c', 3), onDeck: films('d', 3), recent: films('r', 3) };
    const timings: { duration: number; easing: unknown }[] = [];
    const real = Animated.timing;
    jest.spyOn(Animated, 'timing').mockImplementation(((
      value: Animated.Value,
      config: Animated.TimingAnimationConfig,
    ) => {
      timings.push({ duration: config.duration as number, easing: config.easing });
      return real(value, config);
    }) as typeof Animated.timing);
    render(
      <PlexProvider>
        <SpatialNavigationRoot>
          <HomeContentView
            resource={{ status: 'ready', data }}
            onOpen={() => undefined}
            onRetry={() => undefined}
            onChangeServer={() => undefined}
          />
        </SpatialNavigationRoot>
      </PlexProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('row-resume-0')).toBeTruthy());
    const stack = screen.UNSAFE_getByType(SpatialNavigationScrollView);
    const duration = stack.props.scrollDuration as () => number;
    expect(typeof duration).toBe('function');
    expect(duration()).toBe(motion.stackScroll.durationMs);
    await press(SupportedKeys.Down);
    await act(async () => void jest.advanceTimersByTime(50));
    const scroll = timings.filter((timing) => timing.duration === motion.stackScroll.durationMs);
    expect(scroll.length).toBeGreaterThan(0);
    expect(scroll[0].easing).toBe((globalThis as Record<string, unknown>).__spatialScrollEasing);
  });
});

describe('grille : durée de défilement du jeton (N1.3)', () => {
  it('la grille reçoit une durée calculée : 220 ms, 110 ms en rafale, 0 avec le mouvement réduit', async () => {
    const state = {
      status: 'ready' as const,
      library: { key: '1', title: 'Films', kind: 'movie' as const },
      items: films('g', 30),
      total: 30,
    };
    const view = (reduced: boolean) => (
      <AccessibilityProvider system={system(reduced)}>
        <PlexProvider>
          <SpatialNavigationRoot>
            <LibraryContentView
              kind="movie"
              state={state}
              onOpen={() => undefined}
              onLoadMore={() => undefined}
              onRetry={() => undefined}
              onChangeServer={() => undefined}
            />
          </SpatialNavigationRoot>
        </PlexProvider>
      </AccessibilityProvider>
    );
    render(view(false));
    await act(async () => {});
    const duration = screen.UNSAFE_getByType(SpatialNavigationVirtualizedGrid).props.scrollDuration as () => number;
    expect(duration()).toBe(motion.gridScroll.durationMs);
    focusPace.note();
    jest.advanceTimersByTime(60);
    focusPace.note();
    expect(duration()).toBe(motion.gridScroll.fastMs);
    screen.unmount();
    render(view(true));
    await act(async () => {});
    await act(async () => {});
    const reduced = screen.UNSAFE_getByType(SpatialNavigationVirtualizedGrid).props.scrollDuration as () => number;
    expect(reduced()).toBe(0);
  });
});

describe('rangée horizontale : défilement sans animation en rafale (N1.3)', () => {
  const renderRow = async (reduceMotion: boolean) => {
    const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: () => void }, 'scrollTo');
    render(
      <AccessibilityProvider system={system(reduceMotion)}>
        <PlexProvider>
          <SpatialNavigationRoot>
            <MediaRow
              title="Rangée"
              items={films('x', 8)}
              variant="poster"
              onSelect={() => undefined}
              defaultFocus
              testID="row"
              virtualized={false}
            />
          </SpatialNavigationRoot>
        </PlexProvider>
      </AccessibilityProvider>,
    );
    await act(async () => {});
    scrollTo.mockClear();
    return scrollTo;
  };

  const animatedOf = (call: unknown[]): boolean => (call[0] as { animated: boolean }).animated;

  it('un appui isolé anime, trois appuis à 100 ms défilent sans animation', async () => {
    const scrollTo = await renderRow(false);
    jest.advanceTimersByTime(1000);
    await press(SupportedKeys.Right);
    expect(scrollTo.mock.calls.map(animatedOf)).toEqual([true]);
    scrollTo.mockClear();
    for (let index = 0; index < 3; index += 1) {
      jest.advanceTimersByTime(100);
      await press(SupportedKeys.Right);
    }
    expect(scrollTo.mock.calls).toHaveLength(3);
    expect(scrollTo.mock.calls.map(animatedOf)).toEqual([false, false, false]);
  });

  it('mouvement réduit : jamais animé', async () => {
    const scrollTo = await renderRow(true);
    jest.advanceTimersByTime(1000);
    await press(SupportedKeys.Right);
    expect(scrollTo.mock.calls.length).toBeGreaterThan(0);
    expect(scrollTo.mock.calls.every((call) => !animatedOf(call))).toBe(true);
  });
});

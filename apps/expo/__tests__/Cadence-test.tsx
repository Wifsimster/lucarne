import React from 'react';
import { Animated } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityProvider, focus, motion, type SystemAccessibility } from '@lucarne/shared-ui';
import { useLift } from '@lucarne/shared-ui/src/components/useLift';
import { focusPace } from '@lucarne/shared-ui/src/utils/focusPace';

const system = (reduceMotion: boolean): SystemAccessibility => ({
  reduceMotion: async () => reduceMotion,
  highContrast: async () => false,
});

const wrapperFor =
  (reduceMotion: boolean) =>
  ({ children }: { children: React.ReactNode }) => (
    <AccessibilityProvider system={system(reduceMotion)}>{children}</AccessibilityProvider>
  );

interface Started {
  toValue: number;
  duration: number;
}

let timings: Started[];

beforeEach(() => {
  jest.useFakeTimers();
  focusPace.reset();
  timings = [];
  const real = Animated.timing;
  jest.spyOn(Animated, 'timing').mockImplementation(((
    value: Animated.Value,
    config: Animated.TimingAnimationConfig,
  ) => {
    timings.push({ toValue: config.toValue as number, duration: config.duration as number });
    return real(value, config);
  }) as typeof Animated.timing);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function mount(reduceMotion = false) {
  const hook = renderHook(({ focused }: { focused: boolean }) => useLift(focused, 1.1, undefined, true), {
    initialProps: { focused: false },
    wrapper: wrapperFor(reduceMotion),
  });
  await act(async () => {});
  timings.length = 0;
  return hook;
}

const moveTo = (hook: Awaited<ReturnType<typeof mount>>, focused: boolean) => {
  focusPace.note();
  hook.rerender({ focused });
};

describe('mouvement qui suit la cadence (N1.1)', () => {
  it('un changement isolé garde 200 ms et trois animations', async () => {
    const hook = await mount();
    act(() => moveTo(hook, true));
    expect(timings).toHaveLength(3);
    expect(timings.every((timing) => timing.duration === motion.focus.durationMs)).toBe(true);
    act(() => {
      jest.advanceTimersByTime(motion.focusOut.durationMs * 4);
      moveTo(hook, false);
    });
    expect(timings.slice(3).every((timing) => timing.duration === motion.focusOut.durationMs)).toBe(true);
    expect(timings.slice(3)).toHaveLength(3);
  });

  it('deux changements à 100 ms : prise 110 ms et perte 90 ms, échelle et opacité seulement, jamais le reflet', async () => {
    const first = await mount();
    const second = await mount();
    act(() => moveTo(first, true));
    timings.length = 0;
    act(() => {
      jest.advanceTimersByTime(100);
      moveTo(first, false);
      moveTo(second, true);
    });
    const loss = timings.slice(0, 2);
    const gain = timings.slice(2);
    expect(loss).toEqual([
      { toValue: 1, duration: motion.focusFast.outMs },
      { toValue: focus.dim.opacity, duration: motion.focusFast.outMs },
    ]);
    expect(gain).toEqual([
      { toValue: 1.1, duration: motion.focusFast.inMs },
      { toValue: 1, duration: motion.focusFast.inMs },
    ]);
    expect(timings.some((timing) => timing.duration === motion.settle.durationMs)).toBe(false);
  });

  it('settleMs sans changement : un seul timing de 160 ms sur le reflet, une fois', async () => {
    const hook = await mount();
    act(() => moveTo(hook, true));
    act(() => {
      jest.advanceTimersByTime(100);
      moveTo(hook, false);
    });
    act(() => {
      jest.advanceTimersByTime(80);
      moveTo(hook, true);
    });
    timings.length = 0;
    act(() => {
      jest.advanceTimersByTime(motion.pace.settleMs - 1);
    });
    expect(timings).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(timings).toEqual([{ toValue: 1, duration: motion.settle.durationMs }]);
    act(() => {
      jest.advanceTimersByTime(motion.pace.settleMs * 4);
    });
    expect(timings).toHaveLength(1);
  });

  it('perdre le focus avant la fin de course annule le reflet qui allait arriver', async () => {
    const hook = await mount();
    act(() => {
      moveTo(hook, true);
      jest.advanceTimersByTime(100);
      moveTo(hook, false);
      jest.advanceTimersByTime(50);
      moveTo(hook, true);
      jest.advanceTimersByTime(100);
      moveTo(hook, false);
    });
    timings.length = 0;
    act(() => {
      jest.advanceTimersByTime(motion.pace.settleMs * 2);
    });
    expect(timings).toHaveLength(0);
  });

  it('mouvement réduit : aucune animation, aucun reflet différé', async () => {
    const hook = await mount(true);
    act(() => moveTo(hook, true));
    act(() => {
      jest.advanceTimersByTime(100);
      moveTo(hook, false);
      jest.advanceTimersByTime(100);
      moveTo(hook, true);
      jest.advanceTimersByTime(motion.pace.settleMs * 2);
    });
    expect(timings).toHaveLength(0);
  });
});

describe('cadence des changements de focus', () => {
  it('rend l’intervalle, et n’est rapide que sous fastGapMs et pendant settleMs', () => {
    jest.setSystemTime(10_000);
    expect(focusPace.note()).toBe(Number.POSITIVE_INFINITY);
    expect(focusPace.isFast()).toBe(false);
    jest.setSystemTime(10_000 + motion.pace.fastGapMs - 1);
    expect(focusPace.note()).toBe(motion.pace.fastGapMs - 1);
    expect(focusPace.isFast()).toBe(true);
    jest.setSystemTime(10_000 + motion.pace.fastGapMs - 1 + motion.pace.settleMs);
    expect(focusPace.isFast()).toBe(false);
    expect(focusPace.note()).toBe(motion.pace.settleMs);
    expect(focusPace.isFast()).toBe(false);
  });

  it('garde la fin de course au-dessus du seuil rapide', () => {
    expect(motion.pace.settleMs).toBeGreaterThan(motion.pace.fastGapMs);
  });
});

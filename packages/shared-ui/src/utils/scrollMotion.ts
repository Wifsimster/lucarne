import { useMemo } from 'react';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing } from '../theme';
import { focusPace } from './focusPace';

interface ScrollTiming {
  durationMs: number;
  fastMs: number;
}

const SCROLL_EASING_KEY = '__spatialScrollEasing';

(globalThis as Record<string, unknown>)[SCROLL_EASING_KEY] = easing('douce');

export const scrollDurationFor = (timing: ScrollTiming, reduced: boolean) => (): number =>
  reduced ? 0 : focusPace.isFast() ? timing.fastMs : timing.durationMs;

export function useScrollDuration(timing: ScrollTiming): () => number {
  const { reduced } = useMotionPreference();
  return useMemo(() => scrollDurationFor(timing, reduced), [timing, reduced]);
}

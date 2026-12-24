import { useMemo } from 'react';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { motion } from '../theme';

export interface ScreenTransition {
  animation: 'fade' | 'none';
  animationDuration?: number;
}

export type TransitionScreen = 'Detail' | 'Settings' | 'Player';

export function screenTransitions(reduced: boolean): Record<TransitionScreen, ScreenTransition> {
  const fade: ScreenTransition = {
    animation: 'fade',
    animationDuration: reduced ? motion.reduced.crossfadeMs : motion.screen.durationMs,
  };
  return { Detail: fade, Settings: fade, Player: { animation: 'none' } };
}

export function useScreenTransitions(): Record<TransitionScreen, ScreenTransition> {
  const { reduced } = useMotionPreference();
  return useMemo(() => screenTransitions(reduced), [reduced]);
}

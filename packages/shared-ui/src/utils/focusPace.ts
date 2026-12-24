import { motion } from '../theme/tokens';

interface PaceState {
  last: number;
  gap: number;
}

const NEVER = Number.POSITIVE_INFINITY;

const state: PaceState = { last: -NEVER, gap: NEVER };

export const focusPace = {
  note(now: number = Date.now()): number {
    state.gap = now - state.last;
    state.last = now;
    return state.gap;
  },
  isFast(now: number = Date.now()): boolean {
    return state.gap < motion.pace.fastGapMs && now - state.last < motion.pace.settleMs;
  },
  gap(): number {
    return state.gap;
  },
  reset(): void {
    state.last = -NEVER;
    state.gap = NEVER;
  },
};

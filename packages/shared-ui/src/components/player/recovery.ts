export const RECOVERY_MAX = 3;
export const RECOVERY_RESET_S = 60;
export const STALL_TIMEOUT_MS = 15000;
export const EARLY_END_MARGIN_S = 20;
export const INTERRUPTED_MESSAGE = 'flux interrompu';
export const STALLED_MESSAGE = 'lecture bloquée';

export interface RecoveryBudget {
  take(playedS: number): boolean;
}

export function createRecoveryBudget(max: number = RECOVERY_MAX, resetS: number = RECOVERY_RESET_S): RecoveryBudget {
  let used = 0;
  return {
    take(playedS) {
      if (playedS >= resetS) used = 0;
      if (used >= max) return false;
      used += 1;
      return true;
    },
  };
}

export function endedEarly(positionS: number, durationS: number, marginS: number = EARLY_END_MARGIN_S): boolean {
  return Number.isFinite(durationS) && durationS > 0 && positionS < durationS - marginS;
}

export interface StallWatchdog {
  arm(): void;
  clear(): void;
}

export function createStallWatchdog(onStall: () => void, timeoutMs: number = STALL_TIMEOUT_MS): StallWatchdog {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    arm() {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        onStall();
      }, timeoutMs);
    },
    clear,
  };
}

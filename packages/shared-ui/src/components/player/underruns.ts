export const UNDERRUN_COUNT = 3;
export const UNDERRUN_WINDOW_MS = 30000;
export const UNDERRUN_COUNT_COPY = 2;
export const UNDERRUN_WINDOW_COPY_MS = 60000;
export const BUFFERING_BUDGET_MS = 20000;
export const BUFFERING_WINDOW_MS = 60000;

export interface UnderrunMonitor {
  note(nowMs: number): boolean;
  noteBuffering(durationMs: number, nowMs: number): boolean;
  reset(): void;
}

export function createUnderrunMonitor(
  count: number = UNDERRUN_COUNT,
  windowMs: number = UNDERRUN_WINDOW_MS,
  bufferingBudgetMs: number = BUFFERING_BUDGET_MS,
  bufferingWindowMs: number = BUFFERING_WINDOW_MS,
): UnderrunMonitor {
  let times: number[] = [];
  let stalls: { at: number; ms: number }[] = [];
  const reset = () => {
    times = [];
    stalls = [];
  };
  return {
    note(nowMs) {
      times = times.filter((at) => nowMs - at < windowMs);
      times.push(nowMs);
      if (times.length < count) return false;
      reset();
      return true;
    },
    noteBuffering(durationMs, nowMs) {
      stalls = stalls.filter((stall) => nowMs - stall.at < bufferingWindowMs);
      stalls.push({ at: nowMs, ms: durationMs });
      const total = stalls.reduce((sum, stall) => sum + stall.ms, 0);
      if (total <= bufferingBudgetMs) return false;
      reset();
      return true;
    },
    reset,
  };
}

let shared: { key: string; monitor: UnderrunMonitor } | null = null;

export function underrunMonitorFor(playbackKey: string, mode: string): UnderrunMonitor {
  const key = `${playbackKey}|${mode}`;
  if (shared?.key === key) return shared.monitor;
  const monitor =
    mode === 'transcode'
      ? createUnderrunMonitor()
      : createUnderrunMonitor(UNDERRUN_COUNT_COPY, UNDERRUN_WINDOW_COPY_MS);
  shared = { key, monitor };
  return monitor;
}

export function resetUnderrunMonitors(): void {
  shared = null;
}

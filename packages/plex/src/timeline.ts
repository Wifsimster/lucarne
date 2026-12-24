export type TimelineState = 'playing' | 'paused' | 'stopped';

export const TIMELINE_INTERVAL_MS = 10000;

export interface TimelineReport {
  ratingKey: string;
  state: TimelineState;
  timeMs: number;
  durationMs: number;
}

export interface TimelineReporterOptions {
  ratingKey: string;
  durationMs: number;
  send: (report: TimelineReport) => Promise<void>;
  now?: () => number;
  intervalMs?: number;
}

export interface TimelineReporter {
  sync(state: TimelineState, timeMs: number): void;
}

export function createTimelineReporter(options: TimelineReporterOptions): TimelineReporter {
  const { ratingKey, durationMs, send } = options;
  const now = options.now ?? Date.now;
  const intervalMs = options.intervalMs ?? TIMELINE_INTERVAL_MS;
  let lastState: TimelineState | null = null;
  let lastSentAt = 0;
  let closed = false;

  return {
    sync(state, timeMs) {
      if (closed) return;
      const at = now();
      const changed = state !== lastState;
      if (!changed && (state !== 'playing' || at - lastSentAt < intervalMs)) return;
      lastState = state;
      lastSentAt = at;
      if (state === 'stopped') closed = true;
      send({ ratingKey, state, timeMs: Math.max(0, Math.round(timeMs)), durationMs }).catch(() => undefined);
    },
  };
}

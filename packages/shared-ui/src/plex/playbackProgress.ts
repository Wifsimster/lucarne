import type { PlexItem } from '@lucarne/plex';
import { nextSequence } from '../utils/sequence';

export interface PlaybackProgress {
  positionMs: number;
  durationMs: number;
  at?: number;
}

export const WATCHED_RATIO = 0.9;

const entries = new Map<string, PlaybackProgress>();
const inflight = new Set<Promise<unknown>>();

export function trackStop(request: Promise<unknown>): void {
  const tracked: Promise<unknown> = request.then(
    () => undefined,
    () => undefined,
  );
  inflight.add(tracked);
  void tracked.then(() => inflight.delete(tracked));
}

export const STOP_WAIT_MS = 2000;

export async function whenStopsSettled(): Promise<void> {
  const timer: { cancel: () => void } = { cancel: () => undefined };
  const capped = new Promise<void>((resolve) => {
    const handle = setTimeout(resolve, STOP_WAIT_MS);
    timer.cancel = () => clearTimeout(handle);
  });
  const settled = (async () => {
    while (inflight.size > 0) await Promise.all([...inflight]);
  })();
  try {
    await Promise.race([settled, capped]);
  } finally {
    timer.cancel();
  }
}

export function rememberProgress(ratingKey: string, positionMs: number, durationMs: number): void {
  entries.set(ratingKey, { positionMs, durationMs, at: nextSequence() });
}

export function forgetProgress(ratingKey: string): void {
  entries.delete(ratingKey);
}

export function progressOf(ratingKey: string): PlaybackProgress | null {
  return entries.get(ratingKey) ?? null;
}

export function settledProgress(): () => void {
  const known = [...entries];
  return () => {
    for (const [ratingKey, progress] of known) {
      if (entries.get(ratingKey) === progress) entries.delete(ratingKey);
    }
  };
}

export function resetProgress(): void {
  entries.clear();
  inflight.clear();
}

export function withProgress(item: PlexItem, progress: PlaybackProgress | null): PlexItem {
  if (!progress || progress.positionMs <= 0) return item;
  if (item.type !== 'movie' && item.type !== 'episode') return item;
  const duration = item.duration ?? progress.durationMs;
  if (duration > 0 && progress.positionMs >= duration * WATCHED_RATIO) return item;
  return { ...item, viewOffset: progress.positionMs, duration: item.duration ?? progress.durationMs };
}

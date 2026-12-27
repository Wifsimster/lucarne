import { activeMarker, isLastCredits, type PlexMarker } from '@lucarne/plex';
import { SupportedKeys } from '../../app/remote-control/SupportedKeys';
import { motion } from '../../theme';

export type SkipKind = 'intro' | 'credits' | 'next';

export interface SkipView {
  marker: PlexMarker | null;
  kind: SkipKind | null;
  visible: boolean;
  countdownS: number | null;
  countdownTotalS: number | null;
}

export const COUNTDOWN_TICK_MS = 1000;

export const SKIP_HIDDEN: SkipView = {
  marker: null,
  kind: null,
  visible: false,
  countdownS: null,
  countdownTotalS: null,
};

interface SkipPromptOptions {
  onChange: (view: SkipView) => void;
  onNext: () => void;
  onSkip?: () => void;
  autoSkip?: () => boolean;
  autoNext?: () => boolean;
  idleMs?: number;
  countdownS?: number;
  autoCountdownS?: number;
}

export interface SkipPrompt {
  sync: (markers: readonly PlexMarker[] | undefined, positionMs: number, hasNext: boolean) => void;
  key: (key: SupportedKeys) => boolean;
  dismiss: () => void;
  back: () => boolean;
  runningCountdown: () => boolean;
  view: () => SkipView;
  dispose: () => void;
}

const markerId = (marker: PlexMarker): string => `${marker.type}:${marker.startMs}`;

export function kindOf(markers: readonly PlexMarker[] | undefined, marker: PlexMarker, hasNext: boolean): SkipKind {
  if (marker.type === 'intro') return 'intro';
  return hasNext && isLastCredits(markers, marker) ? 'next' : 'credits';
}

export function createSkipPrompt({
  onChange,
  onNext,
  onSkip = () => undefined,
  autoSkip = () => false,
  autoNext = () => true,
  idleMs = motion.skip.idleMs,
  countdownS = motion.skip.countdownS,
  autoCountdownS = motion.skip.autoCountdownS,
}: SkipPromptOptions): SkipPrompt {
  let current: SkipView = SKIP_HIDDEN;
  let id: string | null = null;
  let cancelled = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const publish = (next: SkipView): void => {
    if (
      next.marker === current.marker &&
      next.kind === current.kind &&
      next.visible === current.visible &&
      next.countdownS === current.countdownS &&
      next.countdownTotalS === current.countdownTotalS
    ) {
      return;
    }
    current = next;
    onChange(next);
  };

  const clearIdle = (): void => {
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = null;
  };

  const clearTick = (): void => {
    if (tickTimer !== null) clearInterval(tickTimer);
    tickTimer = null;
  };

  const armIdle = (): void => {
    clearIdle();
    if (tickTimer !== null) return;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      publish({ ...current, visible: false });
    }, idleMs);
  };

  const cancelCountdown = (): void => {
    cancelled = true;
    clearTick();
    if (current.countdownS !== null) publish({ ...current, countdownS: null, countdownTotalS: null });
  };

  const startCountdown = (total: number, done: () => void): void => {
    clearIdle();
    let remaining = total;
    publish({ ...current, countdownS: remaining, countdownTotalS: total });
    tickTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearTick();
        publish({ ...current, countdownS: null, countdownTotalS: null });
        cancelled = true;
        done();
        return;
      }
      publish({ ...current, countdownS: remaining });
    }, COUNTDOWN_TICK_MS);
  };

  const autoTotal = (marker: PlexMarker, positionMs: number): number =>
    Math.min(autoCountdownS, Math.floor((marker.endMs - positionMs) / COUNTDOWN_TICK_MS) - 1);

  const reset = (): void => {
    clearIdle();
    clearTick();
    id = null;
    cancelled = false;
    publish(SKIP_HIDDEN);
  };

  const sync: SkipPrompt['sync'] = (markers, positionMs, hasNext) => {
    const marker = activeMarker(markers, positionMs);
    if (marker === null) {
      if (id !== null) reset();
      return;
    }
    const kind = kindOf(markers, marker, hasNext);
    if (id !== markerId(marker)) {
      clearIdle();
      clearTick();
      id = markerId(marker);
      cancelled = false;
      publish({ marker, kind, visible: true, countdownS: null, countdownTotalS: null });
    } else if (kind !== current.kind) {
      publish({ ...current, marker, kind });
    }
    const idle = !cancelled && tickTimer === null && current.visible;
    if (kind === 'next' && idle && autoNext()) startCountdown(countdownS, onNext);
    else if (kind !== 'next' && idle && autoSkip() && autoTotal(marker, positionMs) >= 1)
      startCountdown(autoTotal(marker, positionMs), onSkip);
    else if (current.visible && tickTimer === null && idleTimer === null) armIdle();
  };

  const key: SkipPrompt['key'] = (pressed) => {
    if (current.marker === null || pressed === SupportedKeys.Back) return false;
    if (!current.visible) {
      publish({ ...current, visible: true });
      armIdle();
      return pressed === SupportedKeys.Enter;
    }
    if (pressed === SupportedKeys.Enter) return true;
    cancelCountdown();
    armIdle();
    return false;
  };

  const dismiss: SkipPrompt['dismiss'] = () => {
    if (current.marker === null) return;
    cancelCountdown();
    clearIdle();
    publish({ ...current, visible: false });
  };

  const back: SkipPrompt['back'] = () => {
    if (current.marker === null || !current.visible) return false;
    cancelCountdown();
    clearIdle();
    publish({ ...current, visible: false });
    return true;
  };

  return {
    sync,
    key,
    dismiss,
    back,
    runningCountdown: () => tickTimer !== null,
    view: () => current,
    dispose: () => {
      clearIdle();
      clearTick();
    },
  };
}

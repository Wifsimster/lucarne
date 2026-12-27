export const TAP_STEP_S = 10;
export const SCRUB_COMMIT_MS = 700;
export const HOLD_DELAY_MS = 400;
export const HOLD_TICK_MS = 200;
export const REPEAT_SILENCE_MS = 500;
export const HOLD_SAFETY_MS = 15000;

export const HOLD_STAGES: ReadonlyArray<{ untilMs: number; stepS: number }> = [
  { untilMs: 2000, stepS: 10 },
  { untilMs: 5000, stepS: 30 },
  { untilMs: Number.POSITIVE_INFINITY, stepS: 60 },
];

export type ScrubDirection = 1 | -1;

export function holdStepS(heldMs: number): number {
  const stage = HOLD_STAGES.find((candidate) => heldMs < candidate.untilMs);
  return (stage ?? HOLD_STAGES[HOLD_STAGES.length - 1]).stepS;
}

interface ScrubberOptions {
  getBaseS: () => number;
  getDurationS: () => number;
  onChange: (targetS: number | null) => void;
  onCommit: (targetS: number) => void;
  tapStepS?: () => number;
}

export interface Scrubber {
  press: (direction: ScrubDirection) => void;
  release: (direction: ScrubDirection) => void;
  noteKeyUp: () => void;
  cancel: () => void;
  isActive: () => boolean;
}

type Timer = ReturnType<typeof setTimeout>;

export function createScrubber({
  getBaseS,
  getDurationS,
  onChange,
  onCommit,
  tapStepS = () => TAP_STEP_S,
}: ScrubberOptions): Scrubber {
  let targetS: number | null = null;
  let pressed: ScrubDirection | 0 = 0;
  let holding = false;
  let keyUpSeen = false;
  let repeatSeen = false;
  let tapApplied = false;
  let heldMs = 0;
  let holdTimer: Timer | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let commitTimer: Timer | null = null;
  let silenceTimer: Timer | null = null;

  const clamp = (value: number): number => {
    const duration = getDurationS();
    const upper = duration > 0 ? duration : Number.POSITIVE_INFINITY;
    return Math.max(0, Math.min(value, upper));
  };

  const move = (deltaS: number): void => {
    targetS = clamp((targetS ?? getBaseS()) + deltaS);
    onChange(targetS);
  };

  const clearHoldTimers = (): void => {
    if (holdTimer !== null) clearTimeout(holdTimer);
    if (tickTimer !== null) clearInterval(tickTimer);
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    holdTimer = null;
    tickTimer = null;
    silenceTimer = null;
  };

  const clearCommitTimer = (): void => {
    if (commitTimer !== null) clearTimeout(commitTimer);
    commitTimer = null;
  };

  const commit = (): void => {
    clearCommitTimer();
    const target = targetS;
    targetS = null;
    if (target === null) return;
    onChange(null);
    onCommit(target);
  };

  const finishHold = (): void => {
    clearHoldTimers();
    holding = false;
    pressed = 0;
    commit();
  };

  const armSilence = (delayMs: number): void => {
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      silenceTimer = null;
      if (holding) finishHold();
      else pressed = 0;
    }, delayMs);
  };

  const startHold = (direction: ScrubDirection): void => {
    if (holdTimer !== null) clearTimeout(holdTimer);
    holdTimer = null;
    clearCommitTimer();
    holding = true;
    heldMs = 0;
    const step = (): void => {
      move(direction * holdStepS(heldMs));
      heldMs += HOLD_TICK_MS;
    };
    if (tapApplied) heldMs += HOLD_TICK_MS;
    else step();
    tickTimer = setInterval(step, HOLD_TICK_MS);
    armSilence(repeatSeen ? REPEAT_SILENCE_MS : HOLD_SAFETY_MS);
  };

  const press = (direction: ScrubDirection): void => {
    if (pressed === direction) {
      repeatSeen = true;
      if (!holding) startHold(direction);
      armSilence(REPEAT_SILENCE_MS);
      return;
    }
    clearHoldTimers();
    clearCommitTimer();
    holding = false;
    repeatSeen = false;
    tapApplied = false;
    pressed = direction;
    if (keyUpSeen) {
      holdTimer = setTimeout(() => startHold(direction), HOLD_DELAY_MS);
      return;
    }
    tapApplied = true;
    move(direction * tapStepS());
    commitTimer = setTimeout(commit, SCRUB_COMMIT_MS);
    armSilence(REPEAT_SILENCE_MS);
  };

  const noteKeyUp = (): void => {
    keyUpSeen = true;
  };

  const release = (direction: ScrubDirection): void => {
    keyUpSeen = true;
    if (pressed !== direction) return;
    if (holding) {
      finishHold();
      return;
    }
    clearHoldTimers();
    pressed = 0;
    if (tapApplied) return;
    move(direction * tapStepS());
    clearCommitTimer();
    commitTimer = setTimeout(commit, SCRUB_COMMIT_MS);
  };

  const cancel = (): void => {
    clearHoldTimers();
    clearCommitTimer();
    pressed = 0;
    holding = false;
    if (targetS !== null) {
      targetS = null;
      onChange(null);
    }
  };

  const isActive = (): boolean => targetS !== null || pressed !== 0;

  return { press, release, noteKeyUp, cancel, isActive };
}

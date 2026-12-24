export interface QualityStep {
  maxVideoBitrateKbps: number;
  size: string;
  label: string;
}

export const QUALITY_LADDER: readonly QualityStep[] = [
  { maxVideoBitrateKbps: 8000, size: '1920x1080', label: '1080p 8 Mbit/s' },
  { maxVideoBitrateKbps: 4000, size: '1280x720', label: '720p 4 Mbit/s' },
  { maxVideoBitrateKbps: 2000, size: '1280x720', label: '720p 2 Mbit/s' },
  { maxVideoBitrateKbps: 1000, size: '854x480', label: '480p 1 Mbit/s' },
];

export const QUALITY_START_RUNG = 2;
export const QUALITY_STABLE_UP_S = 300;
export const QUALITY_FILE_MARGIN = 0.8;
export const QUALITY_MAX_FAILURES = 2;

export interface QualityController {
  current(): QualityStep;
  rung(): number;
  stepDown(): QualityStep | null;
  noteStable(playedS: number, maxKbps?: number): boolean;
  forFile(bitrateKbps: number | null): QualityStep;
  adopt(step: QualityStep): void;
  capTo(maxKbps: number): void;
}

export function createQualityController(
  ladder: readonly QualityStep[] = QUALITY_LADDER,
  start: number = QUALITY_START_RUNG,
  stableUpS: number = QUALITY_STABLE_UP_S,
): QualityController {
  const last = ladder.length - 1;
  let index = Math.min(Math.max(0, start), last);
  const failures: number[] = ladder.map(() => 0);
  return {
    current: () => ladder[index] as QualityStep,
    rung: () => index,
    stepDown() {
      if (index >= last) return null;
      failures[index] = (failures[index] ?? 0) + 1;
      index += 1;
      return ladder[index] as QualityStep;
    },
    noteStable(playedS, maxKbps) {
      if (playedS < stableUpS || index <= 0 || (failures[index - 1] ?? 0) >= QUALITY_MAX_FAILURES) return false;
      if (maxKbps !== undefined && (ladder[index - 1] as QualityStep).maxVideoBitrateKbps > maxKbps) return false;
      index -= 1;
      return true;
    },
    adopt(step) {
      const found = ladder.indexOf(step);
      if (found >= 0) index = found;
    },
    capTo(maxKbps) {
      const fitting = ladder.findIndex((step) => step.maxVideoBitrateKbps <= maxKbps);
      index = Math.max(index, fitting < 0 ? last : fitting);
    },
    forFile(bitrateKbps) {
      const current = ladder[index] as QualityStep;
      if (bitrateKbps === null) return current;
      const fitting = ladder.findIndex((step) => step.maxVideoBitrateKbps <= bitrateKbps * QUALITY_FILE_MARGIN);
      if (fitting < 0) return ladder[last] as QualityStep;
      return ladder[Math.max(fitting, index)] as QualityStep;
    },
  };
}

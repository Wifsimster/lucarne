export const RESUME_KEYFRAME_MARGIN_S = 10;
export const RESUME_IGNORED_AFTER_S = 4;

export type ResumeCheck = 'reached' | 'waiting' | 'ignored';

export interface ResumeGuard {
  check(positionS: number): ResumeCheck;
}

export function createResumeGuard(targetS: number): ResumeGuard {
  let from: number | null = null;
  return {
    check(positionS) {
      if (positionS >= targetS - RESUME_KEYFRAME_MARGIN_S) return 'reached';
      if (from === null || positionS < from) from = positionS;
      return positionS - from >= RESUME_IGNORED_AFTER_S ? 'ignored' : 'waiting';
    },
  };
}

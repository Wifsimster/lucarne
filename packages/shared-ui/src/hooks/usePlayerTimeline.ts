import { useMemo } from 'react';
import { createTimelineReporter, type TimelineReporter } from '@lucarne/plex';
import { usePlex } from '../plex/PlexProvider';
import { rememberProgress, trackStop } from '../plex/playbackProgress';
import { playerLog } from '../utils/playerLog';

export function usePlayerTimeline(ratingKey: string, durationMs: number): TimelineReporter {
  const { api } = usePlex();
  return useMemo(
    () =>
      createTimelineReporter({
        ratingKey,
        durationMs,
        send: async (report) => {
          if (!api) return;
          const request = api.timeline(report);
          if (report.state === 'stopped') {
            rememberProgress(report.ratingKey, report.timeMs, report.durationMs);
            trackStop(request);
          }
          try {
            await request;
            if (report.state !== 'playing') playerLog('timeline', { state: report.state, timeMs: report.timeMs });
          } catch (error) {
            playerLog('timeline-error', { state: report.state, message: String(error) });
            throw error;
          }
        },
      }),
    [api, ratingKey, durationMs],
  );
}

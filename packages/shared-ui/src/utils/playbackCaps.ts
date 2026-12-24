import { BASELINE_CAPS, type PlaybackCaps } from '@lucarne/plex';

export async function loadPlaybackCaps(): Promise<PlaybackCaps> {
  return BASELINE_CAPS;
}

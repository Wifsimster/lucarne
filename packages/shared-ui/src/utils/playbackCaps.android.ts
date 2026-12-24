import { ANDROID_TV_CAPS, type PlaybackCaps } from '@lucarne/plex';

export async function loadPlaybackCaps(): Promise<PlaybackCaps> {
  return ANDROID_TV_CAPS;
}

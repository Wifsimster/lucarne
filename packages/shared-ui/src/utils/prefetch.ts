import { Image, PixelRatio } from 'react-native';
import { photoUrl, type PlexServerTarget } from '@lucarne/plex';
import { isPlaybackActive } from '../plex/playbackActivity';
import { image, ux } from '../theme';

const MAX_KEYS = 30;

const seen: string[] = [];

export function backdropUri(target: PlexServerTarget, path: string): string {
  const ratio = PixelRatio.get();
  return photoUrl(target, path, ux(image.backdrop.width) * ratio, ux(image.backdrop.height) * ratio);
}

export function prefetchBackdrop(target: PlexServerTarget | null | undefined, path: string | null): boolean {
  if (!target || !path || isPlaybackActive()) return false;
  const uri = backdropUri(target, path);
  if (seen.includes(uri)) return false;
  seen.push(uri);
  if (seen.length > MAX_KEYS) seen.shift();
  Promise.resolve(Image.prefetch(uri)).catch(() => undefined);
  return true;
}

export function forgetPrefetched(): void {
  seen.length = 0;
}

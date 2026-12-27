import type { PlexItem } from '@lucarne/plex';

const holdsEpisodes = (item: PlexItem): boolean => item.type === 'show' || item.type === 'season';

export function isWatched(item: PlexItem): boolean {
  if (holdsEpisodes(item)) {
    return (item.leafCount ?? 0) > 0 && (item.viewedLeafCount ?? 0) >= (item.leafCount ?? 0);
  }
  return item.viewCount > 0;
}

export function withWatched(item: PlexItem, watched: boolean | null): PlexItem {
  if (watched === null) return item;
  return { ...item, viewCount: watched ? Math.max(1, item.viewCount) : 0, viewOffset: null };
}

export type WatchedState = { watched: boolean; left: number };

const NOTHING: WatchedState = { watched: false, left: 0 };
const WATCHED: WatchedState = { watched: true, left: 0 };

export function watchedState(item: PlexItem): WatchedState {
  if (isWatched(item)) return (item.viewOffset ?? 0) > 0 ? NOTHING : WATCHED;
  if (!holdsEpisodes(item) || !item.leafCount) return NOTHING;
  return { watched: false, left: item.leafCount - Math.max(0, item.viewedLeafCount ?? 0) };
}

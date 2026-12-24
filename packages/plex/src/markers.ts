import type { PlexItem, PlexMarker } from './types.ts';

export function activeMarker(markers: readonly PlexMarker[] | undefined, positionMs: number): PlexMarker | null {
  if (!markers || !Number.isFinite(positionMs)) return null;
  let found: PlexMarker | null = null;
  for (const marker of markers) {
    if (marker.startMs <= positionMs && positionMs < marker.endMs) {
      if (found === null || marker.startMs < found.startMs) found = marker;
    }
  }
  return found;
}

export function isLastCredits(markers: readonly PlexMarker[] | undefined, marker: PlexMarker): boolean {
  if (marker.type !== 'credits') return false;
  return !(markers ?? []).some((other) => other.type === 'credits' && other.startMs > marker.startMs);
}

export const END_TOLERANCE_MS = 1000;

export function reachesEnd(marker: PlexMarker, durationMs: number): boolean {
  return durationMs > 0 && marker.endMs >= durationMs - END_TOLERANCE_MS;
}

export interface SiblingSource {
  children(ratingKey: string): Promise<PlexItem[]>;
}

const byIndex = (a: PlexItem, b: PlexItem): number => (a.index ?? 0) - (b.index ?? 0);

export function nextInOrder(items: readonly PlexItem[], currentIndex: number | null): PlexItem | null {
  const after = items
    .filter((item) => item.index !== null && (currentIndex === null || item.index > currentIndex))
    .sort(byIndex);
  return after[0] ?? null;
}

export async function resolveNextEpisode(source: SiblingSource, item: PlexItem): Promise<PlexItem | null> {
  if (item.type !== 'episode' || item.index === null) return null;
  if (item.parentRatingKey) {
    const siblings = await source.children(item.parentRatingKey);
    const inSeason = nextInOrder(
      siblings.filter((sibling) => sibling.type === 'episode'),
      item.index,
    );
    if (inSeason) return inSeason;
  }
  if (!item.grandparentRatingKey || item.parentIndex === null) return null;
  const seasons = await source.children(item.grandparentRatingKey);
  const later = seasons
    .filter(
      (candidate) => candidate.type === 'season' && candidate.index !== null && candidate.index > item.parentIndex!,
    )
    .sort(byIndex);
  for (const season of later) {
    const episodes = await source.children(season.ratingKey);
    const first = nextInOrder(
      episodes.filter((episode) => episode.type === 'episode'),
      null,
    );
    if (first) return first;
  }
  return null;
}

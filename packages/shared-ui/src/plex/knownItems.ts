import type { PlexItem } from '@lucarne/plex';

const MAX_KNOWN = 20;
const known = new Map<string, PlexItem>();

export function rememberItem(item: PlexItem): void {
  if (item.type !== 'movie' && item.type !== 'episode' && item.type !== 'show') return;
  known.delete(item.ratingKey);
  known.set(item.ratingKey, item);
  const oldest = known.keys().next().value;
  if (known.size > MAX_KNOWN && oldest !== undefined) known.delete(oldest);
}

export const knownItem = (ratingKey: string): PlexItem | null => known.get(ratingKey) ?? null;

export const resetKnownItems = (): void => known.clear();

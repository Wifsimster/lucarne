import type { PlexItem, PlexPage } from '@lucarne/plex';
import { isPlaceholder, PLACEHOLDER } from './placeholder';

export const FILL_BEHIND = 24;
export const FILL_AHEAD = 40;

export interface LoadedItems {
  items: PlexItem[];
  total: number;
}

export function extendTo(items: readonly PlexItem[], total: number): PlexItem[] {
  return [...items, ...Array.from({ length: Math.max(0, total - items.length) }, () => PLACEHOLDER)];
}

export function withPage({ items, total }: LoadedItems, page: PlexPage): LoadedItems {
  if (page.offset < items.length) {
    const placed = [...items];
    page.items.slice(0, items.length - page.offset).forEach((item, at) => {
      placed[page.offset + at] = item;
    });
    return { items: placed, total };
  }
  const known = new Set(items.map((item) => item.ratingKey));
  const fresh = page.items.filter((item) => !known.has(item.ratingKey));
  const next = [...items, ...fresh];
  return { items: next, total: fresh.length === 0 ? next.length : page.total };
}

export function missingPages({ items, total }: LoadedItems, index: number, pageSize: number): number[] {
  const from = Math.max(0, index - FILL_BEHIND);
  const to = Math.min(total, index + FILL_AHEAD);
  const offsets: number[] = [];
  for (let offset = Math.floor(from / pageSize) * pageSize; offset < to; offset += pageSize) {
    const page = items.slice(offset, Math.min(total, offset + pageSize));
    if (offset >= items.length || page.some(isPlaceholder)) offsets.push(offset);
  }
  return offsets;
}

export function withWatchState(items: PlexItem[], fresh: PlexItem): PlexItem[] {
  const at = items.findIndex((item) => item.ratingKey === fresh.ratingKey);
  const old = items[at];
  if (!old) return items;
  const { viewCount, viewOffset, leafCount, viewedLeafCount } = fresh;
  const same =
    old.viewCount === viewCount &&
    old.viewOffset === viewOffset &&
    old.leafCount === leafCount &&
    old.viewedLeafCount === viewedLeafCount;
  if (same) return items;
  const next = [...items];
  next[at] = { ...old, viewCount, viewOffset, leafCount, viewedLeafCount };
  return next;
}

import { useSyncExternalStore } from 'react';
import type { PlexItem, PlexServerApi } from '@lucarne/plex';
import { nextSequence } from '../utils/sequence';
import { progressOf, trackStop, withProgress, WATCHED_RATIO } from './playbackProgress';
import { withWatched } from './watched';

interface Mark {
  id: number;
  key: string;
  parents: readonly string[];
  watched: boolean;
  delta: number;
  settledAt: number | null;
}

const MAX_MARKS = 100;

let marks: readonly Mark[] = [];
let version = 0;
let queue: Promise<unknown> = Promise.resolve();
let stamps = new WeakMap<PlexItem, number>();
const listeners = new Set<() => void>();

const publish = (next: readonly Mark[]): void => {
  marks = next;
  version += 1;
  listeners.forEach((listener) => listener());
};

const isGroup = (item: PlexItem): boolean => item.type === 'show' || item.type === 'season';

const deltaOf = (item: PlexItem, watched: boolean): number => {
  if (isGroup(item)) return (watched ? (item.leafCount ?? 0) : 0) - (item.viewedLeafCount ?? 0);
  if (item.viewCount > 0) return watched ? 0 : -1;
  return watched ? 1 : 0;
};

const covers = (mark: Mark, item: PlexItem): boolean =>
  mark.key === item.ratingKey || mark.key === item.parentRatingKey || mark.key === item.grandparentRatingKey;

function applyMark(item: PlexItem, mark: Mark): PlexItem {
  if (covers(mark, item)) {
    return isGroup(item)
      ? { ...item, viewedLeafCount: mark.watched ? item.leafCount : 0 }
      : withWatched(item, mark.watched);
  }
  if (!isGroup(item) || mark.delta === 0 || !mark.parents.includes(item.ratingKey)) return item;
  const total = item.leafCount ?? 0;
  return { ...item, viewedLeafCount: Math.min(total, Math.max(0, (item.viewedLeafCount ?? 0) + mark.delta)) };
}

export function currentItem(item: PlexItem): PlexItem {
  const stamp = stamps.get(item) ?? 0;
  const active = marks.filter((mark) => mark.settledAt === null || mark.settledAt > stamp);
  const marked = active.reduce(applyMark, item);
  const progress = isGroup(item) ? null : progressOf(item.ratingKey);
  if (progress === null || active.some((mark) => covers(mark, item) && mark.id > (progress.at ?? 0))) return marked;
  const duration = item.duration ?? progress.durationMs;
  if (duration > 0 && progress.positionMs >= duration * WATCHED_RATIO) return withWatched(marked, true);
  return withProgress(marked, progress);
}

export function currentItems<T extends readonly PlexItem[]>(items: T): T {
  const next = items.map(currentItem);
  return next.some((item, index) => item !== items[index]) ? (next as unknown as T) : items;
}

export function markWatched(api: PlexServerApi, item: PlexItem, watched: boolean): Promise<void> {
  const mark: Mark = {
    id: nextSequence(),
    key: item.ratingKey,
    parents: [item.parentRatingKey, item.grandparentRatingKey].filter((key): key is string => Boolean(key)),
    watched,
    delta: deltaOf(item, watched),
    settledAt: null,
  };
  const room = marks.length < MAX_MARKS ? marks : marks.filter((entry) => entry.settledAt === null);
  publish([...room, mark]);
  const request = queue.then(() => api.setWatched(item.ratingKey, watched));
  queue = request.catch(() => undefined);
  trackStop(request);
  return request.then(
    () => {
      const settledAt = nextSequence();
      publish(marks.map((entry) => (entry.id === mark.id ? { ...entry, settledAt } : entry)));
    },
    (error: unknown) => {
      publish(marks.filter((entry) => entry.id !== mark.id));
      throw error;
    },
  );
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const readVersion = (): number => version;

export const useWatchMarks = (): number => useSyncExternalStore(subscribe, readVersion, readVersion);

export function resetWatchMarks(): void {
  stamps = new WeakMap();
  queue = Promise.resolve();
  publish([]);
}

const stampAll = (items: readonly PlexItem[], at: number): void =>
  items.forEach((item) => {
    if (!stamps.has(item)) stamps.set(item, at);
  });

export function copyStamp(from: PlexItem, to: PlexItem | undefined): void {
  const stamp = stamps.get(from);
  if (to && stamp !== undefined) stamps.set(to, stamp);
}

export function withStamps(api: PlexServerApi): PlexServerApi {
  const stamped = async <T>(request: Promise<T>, itemsOf: (result: T) => readonly PlexItem[]): Promise<T> => {
    const at = nextSequence();
    const result = await request;
    stampAll(itemsOf(result), at);
    return result;
  };
  const list = (items: PlexItem[]) => items;
  return {
    ...api,
    continueWatching: () => stamped(api.continueWatching(), list),
    onDeck: () => stamped(api.onDeck(), list),
    recentlyAdded: () => stamped(api.recentlyAdded(), list),
    children: (ratingKey) => stamped(api.children(ratingKey), list),
    metadata: (ratingKey) => stamped(api.metadata(ratingKey), (item) => (item ? [item] : [])),
    libraryPage: (...args) => stamped(api.libraryPage(...args), (page) => page.items),
    search: (...args) => stamped(api.search(...args), (results) => [...results.movies, ...results.shows]),
  };
}

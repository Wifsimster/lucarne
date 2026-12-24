import { useCallback, useEffect, useRef, useState } from 'react';
import { foldText, type KeyValueStorage } from '@lucarne/plex';
import { layout } from '../theme';
import { storage as defaultStorage } from './storage';

export const RECENT_SEARCHES_KEY = 'lucarne.search.recent';

export function parseRecent(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
      .slice(0, layout.search.recentMax);
  } catch {
    return [];
  }
}

export function addRecent(list: readonly string[], query: string): string[] {
  const text = query.trim();
  if (text === '') return [...list];
  const folded = foldText(text);
  return [text, ...list.filter((entry) => foldText(entry) !== folded)].slice(0, layout.search.recentMax);
}

export interface RecentSearches {
  recents: readonly string[];
  add: (query: string) => void;
  clear: () => void;
}

export function useRecentSearches(storage: KeyValueStorage = defaultStorage): RecentSearches {
  const [recents, setRecents] = useState<readonly string[]>([]);
  const latest = useRef<readonly string[]>([]);
  latest.current = recents;

  useEffect(() => {
    let active = true;
    storage.getItem(RECENT_SEARCHES_KEY).then(
      (raw) => {
        if (!active) return;
        const stored = parseRecent(raw);
        const own = latest.current;
        const ordered = [
          ...own,
          ...stored.filter((entry) => !own.some((mine) => foldText(mine) === foldText(entry))),
        ].slice(0, layout.search.recentMax);
        latest.current = ordered;
        setRecents(ordered);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [storage]);

  const save = useCallback(
    (next: readonly string[]) => {
      latest.current = next;
      setRecents(next);
      const write =
        next.length === 0
          ? storage.removeItem(RECENT_SEARCHES_KEY)
          : storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      write.catch(() => undefined);
    },
    [storage],
  );

  const add = useCallback((query: string) => save(addRecent(latest.current, query)), [save]);
  const clear = useCallback(() => save([]), [save]);

  return { recents, add, clear };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PlexHttpError,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_CHARS,
  SEARCH_SKELETON_MS,
  SEARCH_TIMEOUT_MS,
  normalizeQuery,
  type PlexSearchResults,
  type PlexServerApi,
} from '@lucarne/plex';
import { copy } from '../copy';

export type SearchStatus = 'idle' | 'loading' | 'results' | 'none' | 'error';
export type SearchErrorKind = 'timeout' | 'network' | 'server' | 'unauthorized';

export const SEARCH_CACHE_SIZE = 10;
export const SEARCH_CACHE_MS = 60000;

export const NO_RESULTS: PlexSearchResults = { movies: [], shows: [], moreMovies: false, moreShows: false };

export interface SearchState {
  status: SearchStatus;
  query: string;
  results: PlexSearchResults;
  pending: boolean;
  slow: boolean;
  error: SearchErrorKind | null;
  announce: string;
}

export interface SearchActions extends SearchState {
  retry: () => void;
  revalidate: () => void;
}

export interface UseSearchOptions {
  onUnauthorized?: () => void;
}

interface Core {
  status: SearchStatus;
  results: PlexSearchResults;
  pending: boolean;
  slow: boolean;
  error: SearchErrorKind | null;
}

const IDLE: Core = { status: 'idle', results: NO_RESULTS, pending: false, slow: false, error: null };

const isEmpty = (results: PlexSearchResults): boolean => results.movies.length + results.shows.length === 0;

const settled = (results: PlexSearchResults): Core => ({
  status: isEmpty(results) ? 'none' : 'results',
  results,
  pending: false,
  slow: false,
  error: null,
});

const failed = (error: SearchErrorKind): Core => ({ ...IDLE, status: 'error', error });

function errorKind(error: unknown): SearchErrorKind {
  if (error instanceof PlexHttpError) return error.isUnauthorized ? 'unauthorized' : 'server';
  return 'network';
}

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError';

export const announceOf = (core: Pick<Core, 'status' | 'results'>): string =>
  core.status === 'results' || core.status === 'none'
    ? copy.search.announce(core.results.movies.length, core.results.shows.length)
    : '';

interface CacheEntry {
  at: number;
  results: PlexSearchResults;
}

export function useSearch(api: PlexServerApi | null, value: string, options: UseSearchOptions = {}): SearchActions {
  const query = useMemo(() => normalizeQuery(value), [value]);
  const key = query.toLowerCase();
  const valid = query.length >= SEARCH_MIN_CHARS;
  const [core, setCore] = useState<Core>(IDLE);
  const [attempt, setAttempt] = useState(0);
  const coreRef = useRef(core);
  coreRef.current = core;
  const cache = useRef(new Map<string, CacheEntry>());
  const live = useRef({
    seq: 0,
    controller: null as AbortController | null,
    timers: [] as ReturnType<typeof setTimeout>[],
  });
  const unauthorized = useRef(options.onUnauthorized);
  unauthorized.current = options.onUnauthorized;

  const cancel = useCallback(() => {
    live.current.seq += 1;
    live.current.controller?.abort();
    live.current.controller = null;
    live.current.timers.forEach(clearTimeout);
    live.current.timers = [];
  }, []);

  const fresh = useCallback((cacheKey: string): PlexSearchResults | null => {
    const entry = cache.current.get(cacheKey);
    if (!entry) return null;
    if (Date.now() - entry.at > SEARCH_CACHE_MS) {
      cache.current.delete(cacheKey);
      return null;
    }
    return entry.results;
  }, []);

  const request = useCallback(
    (text: string, cacheKey: string) => {
      if (!api) return;
      cancel();
      const mine = live.current.seq;
      const controller = new AbortController();
      live.current.controller = controller;
      setCore((previous) => ({
        status: previous.status === 'results' ? 'results' : 'loading',
        results: previous.status === 'results' ? previous.results : NO_RESULTS,
        pending: true,
        slow: false,
        error: null,
      }));
      const current = () => live.current.seq === mine;
      live.current.timers.push(
        setTimeout(() => {
          if (current()) setCore((previous) => ({ ...previous, slow: true }));
        }, SEARCH_SKELETON_MS),
        setTimeout(() => {
          if (!current()) return;
          cancel();
          setCore(failed('timeout'));
        }, SEARCH_TIMEOUT_MS),
      );
      api.search(text, controller.signal).then(
        (results) => {
          if (!current()) return;
          live.current.timers.forEach(clearTimeout);
          live.current.timers = [];
          cache.current.delete(cacheKey);
          cache.current.set(cacheKey, { at: Date.now(), results });
          while (cache.current.size > SEARCH_CACHE_SIZE) {
            const oldest = cache.current.keys().next().value;
            if (oldest === undefined) break;
            cache.current.delete(oldest);
          }
          setCore(settled(results));
        },
        (error: unknown) => {
          if (!current() || isAbort(error)) return;
          live.current.timers.forEach(clearTimeout);
          live.current.timers = [];
          const kind = errorKind(error);
          setCore(failed(kind));
          if (kind === 'unauthorized') unauthorized.current?.();
        },
      );
    },
    [api, cancel],
  );

  useEffect(() => {
    cancel();
    if (!valid || !api) {
      setCore(IDLE);
      return undefined;
    }
    const cached = fresh(key);
    if (cached) {
      setCore(settled(cached));
      return undefined;
    }
    const timer = setTimeout(() => request(query, key), SEARCH_DEBOUNCE_MS);
    live.current.timers.push(timer);
    return cancel;
  }, [api, valid, query, key, attempt, cancel, fresh, request]);

  const retry = useCallback(() => {
    cache.current.delete(key);
    setCore((previous) => ({ ...previous, status: previous.status === 'error' ? 'loading' : previous.status }));
    setAttempt((count) => count + 1);
  }, [key]);

  const revalidate = useCallback(() => {
    if (!valid || !api || coreRef.current.pending) return;
    if (fresh(key)) return;
    request(query, key);
  }, [api, valid, key, query, fresh, request]);

  const state: SearchState = {
    ...core,
    query,
    announce: announceOf(core),
  };
  return { ...state, retry, revalidate };
}

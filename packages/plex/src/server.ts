import { plexHeaders } from './client.ts';
import { directUrl, probeUrl, type PlaybackPlan, type ProbeResult } from './playback.ts';
import type { QualityStep } from './quality.ts';
import { pingStream, prepareStream, stopStream, type StreamPrepared } from './stream.ts';
import { PlexHttpError } from './errors.ts';
import { genreQuery, sortField, type LibrarySort } from './browse.ts';
import {
  dedupe,
  parseGenres,
  parseItems,
  parseLetters,
  parseLibraries,
  parseMetadata,
  parsePage,
  parseSearchHubs,
  showLevel,
} from './media.ts';
import { selectStreamsQuery, type PlaybackTracks, type SelectStreamsRequest } from './tracks.ts';
import { resolveNextEpisode } from './markers.ts';
import { SEARCH_LIMIT } from './search.ts';
import type { TimelineReport } from './timeline.ts';
import type {
  FetchLike,
  PlexDevice,
  PlexGenre,
  PlexItem,
  PlexLetter,
  PlexLibrary,
  PlexLibraryKind,
  PlexPage,
  PlexPart,
  PlexSearchResults,
  PlexServerTarget,
} from './types.ts';

export const PAGE_SIZE = 60;
export const HOME_ROW_SIZE = 30;

const TYPE_OF_KIND: Record<PlexLibraryKind, number> = { movie: 1, show: 2 };

export const VF_AUDIO_LANGUAGE = 'fr';

export interface LibraryFilter {
  audioLanguage?: string;
  unwatched?: boolean;
  genres?: readonly string[];
  sort?: LibrarySort;
}

function filterQuery(filter?: LibraryFilter): string {
  const audio = filter?.audioLanguage ? `&audioLanguage=${encodeURIComponent(filter.audioLanguage)}` : '';
  const watched = filter?.unwatched === undefined ? '' : `&unwatched=${filter.unwatched ? 1 : 0}`;
  return `${audio}${watched}${genreQuery(filter?.genres)}`;
}

export function libraryQuery(kind: PlexLibraryKind, filter?: LibraryFilter): string {
  return `type=${TYPE_OF_KIND[kind]}&sort=${sortField(filter?.sort)}${filterQuery(filter)}`;
}

export interface PlexServerApiOptions {
  fetch: FetchLike;
  device: PlexDevice;
  clientId: string;
  target: PlexServerTarget;
  requestTimeoutMs?: number;
}

export interface PlexServerApi {
  target: PlexServerTarget;
  libraries(): Promise<PlexLibrary[]>;
  continueWatching(): Promise<PlexItem[]>;
  onDeck(): Promise<PlexItem[]>;
  recentlyAdded(): Promise<PlexItem[]>;
  libraryPage(library: PlexLibrary, offset: number, size?: number, filter?: LibraryFilter): Promise<PlexPage>;
  letters(library: PlexLibrary, filter?: LibraryFilter): Promise<PlexLetter[]>;
  genres(library: PlexLibrary): Promise<PlexGenre[]>;
  metadata(ratingKey: string, signal?: AbortSignal): Promise<PlexItem | null>;
  children(ratingKey: string): Promise<PlexItem[]>;
  nextEpisode(item: PlexItem): Promise<PlexItem | null>;
  timeline(report: TimelineReport): Promise<void>;
  mediaUrl(part: PlexPart): string;
  probeMedia(url: string): Promise<ProbeResult>;
  prepareStream(request: StreamRequest): Promise<StreamPrepared>;
  stopStream(session: string): Promise<void>;
  pingStream(session: string): Promise<boolean>;
  selectStreams(request: SelectStreamsRequest): Promise<void>;
  setWatched(ratingKey: string, watched: boolean): Promise<void>;
  search(query: string, signal?: AbortSignal): Promise<PlexSearchResults>;
}

export interface StreamRequest {
  ratingKey: string;
  plan: PlaybackPlan;
  session: string;
  offsetMs: number;
  audioCodecs?: readonly string[];
  tracks?: PlaybackTracks;
  quality?: QualityStep;
}

export const STREAM_DECISION_TIMEOUT_MS = 15000;
export const REQUEST_TIMEOUT_MS = 15000;
export const LIBRARIES_CACHE_TTL_MS = 300000;
export const CHILDREN_CACHE_TTL_MS = 60000;
export const METADATA_CACHE_TTL_MS = 30000;
const CACHE_MAX_ENTRIES = 100;
const LIBRARY_PROVIDER = 'com.plexapp.plugins.library';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function createTtlCache<T>(ttlMs: number, maxEntries: number = CACHE_MAX_ENTRIES) {
  const entries = new Map<string, CacheEntry<T>>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): T | undefined {
    const entry = entries.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function set(key: string, value: T): void {
    if (entries.has(key)) entries.delete(key);
    entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    if (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
  }

  async function fetchOrReuse(key: string, loader: () => Promise<T>, deduplicate: boolean): Promise<T> {
    const cached = get(key);
    if (cached !== undefined) return cached;
    if (deduplicate) {
      const pending = inflight.get(key);
      if (pending) return pending;
    }
    const promise = loader().then(
      (value) => {
        if (deduplicate && inflight.get(key) === promise) inflight.delete(key);
        set(key, value);
        return value;
      },
      (error) => {
        if (deduplicate && inflight.get(key) === promise) inflight.delete(key);
        throw error;
      },
    );
    if (deduplicate) inflight.set(key, promise);
    return promise;
  }

  return {
    fetchOrReuse,
    delete(key: string): void {
      entries.delete(key);
    },
    clear(): void {
      entries.clear();
    },
  };
}

const segment = (value: string): string => encodeURIComponent(value);

export function createPlexServerApi(options: PlexServerApiOptions): PlexServerApi {
  const { device, clientId, target, requestTimeoutMs = REQUEST_TIMEOUT_MS } = options;
  const base = target.uri.replace(/\/+$/, '');
  const librariesCache = createTtlCache<PlexLibrary[]>(LIBRARIES_CACHE_TTL_MS, 1);
  const genresCache = createTtlCache<PlexGenre[]>(LIBRARIES_CACHE_TTL_MS);
  const childrenCache = createTtlCache<PlexItem[]>(CHILDREN_CACHE_TTL_MS);
  const metadataCache = createTtlCache<PlexItem | null>(METADATA_CACHE_TTL_MS);
  const probeCache = createTtlCache<ProbeResult>(CHILDREN_CACHE_TTL_MS);

  async function get(path: string, paging?: { offset: number; size: number }, signal?: AbortSignal): Promise<unknown> {
    const headers = plexHeaders(device, clientId, target.token);
    if (paging) {
      headers['X-Plex-Container-Start'] = String(paging.offset);
      headers['X-Plex-Container-Size'] = String(paging.size);
    }
    const controller = signal ? null : new AbortController();
    const timer = controller ? setTimeout(() => controller.abort(), requestTimeoutMs) : null;
    try {
      const response = await options.fetch(`${base}${path}`, {
        headers,
        signal: signal ?? controller?.signal,
      });
      if (!response.ok) throw new PlexHttpError(response.status);
      return response.json();
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  const children = async (ratingKey: string): Promise<PlexItem[]> =>
    childrenCache.fetchOrReuse(
      ratingKey,
      async () => parseItems(await get(`/library/metadata/${segment(ratingKey)}/children`)),
      true,
    );

  const firstPage = (size: number) => ({ offset: 0, size });

  return {
    target,
    async libraries() {
      return librariesCache.fetchOrReuse('all', async () => parseLibraries(await get('/library/sections')), true);
    },
    async continueWatching() {
      return dedupe(parseItems(await get('/hubs/continueWatching', firstPage(HOME_ROW_SIZE))));
    },
    async onDeck() {
      return dedupe(parseItems(await get('/hubs/home/onDeck', firstPage(HOME_ROW_SIZE))));
    },
    async recentlyAdded() {
      const items = parseItems(await get('/library/recentlyAdded', firstPage(HOME_ROW_SIZE)));
      return dedupe(items.map(showLevel));
    },
    async libraryPage(library, offset, size = PAGE_SIZE, filter) {
      const query = libraryQuery(library.kind, filter);
      const raw = await get(`/library/sections/${segment(library.key)}/all?${query}`, { offset, size });
      return parsePage(raw, offset);
    },
    async letters(library, filter) {
      const query = `type=${TYPE_OF_KIND[library.kind]}${filterQuery(filter)}`;
      return parseLetters(await get(`/library/sections/${segment(library.key)}/firstCharacter?${query}`));
    },
    async genres(library) {
      return genresCache.fetchOrReuse(
        library.key,
        async () =>
          parseGenres(await get(`/library/sections/${segment(library.key)}/genre?type=${TYPE_OF_KIND[library.kind]}`)),
        true,
      );
    },
    async metadata(ratingKey, signal) {
      return metadataCache.fetchOrReuse(
        ratingKey,
        async () =>
          parseMetadata(
            await get(`/library/metadata/${segment(ratingKey)}?includeMarkers=1&includeChapters=1`, undefined, signal),
          ),
        signal === undefined,
      );
    },
    mediaUrl(part) {
      return directUrl(target, part);
    },
    async probeMedia(url) {
      const result = await probeCache.fetchOrReuse(url, () => probeUrl(options.fetch, url, device, clientId), true);
      if (!result.ok) probeCache.delete(url);
      return result;
    },
    prepareStream(request) {
      return prepareStream(options.fetch, target, { ...request, device, clientId }, STREAM_DECISION_TIMEOUT_MS);
    },
    stopStream(session) {
      return stopStream(options.fetch, target, session);
    },
    pingStream(session) {
      return pingStream(options.fetch, target, session);
    },
    async selectStreams(request) {
      const headers = plexHeaders(device, clientId, target.token);
      const response = await options.fetch(`${base}/library/parts/${request.partId}?${selectStreamsQuery(request)}`, {
        method: 'PUT',
        headers,
      });
      if (!response.ok) throw new PlexHttpError(response.status);
      metadataCache.clear();
    },
    async setWatched(ratingKey, watched) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
      try {
        const action = watched ? 'scrobble' : 'unscrobble';
        const response = await options.fetch(
          `${base}/:/${action}?identifier=${LIBRARY_PROVIDER}&key=${segment(ratingKey)}`,
          { method: 'PUT', headers: plexHeaders(device, clientId, target.token), signal: controller.signal },
        );
        if (!response.ok) throw new PlexHttpError(response.status);
      } finally {
        clearTimeout(timer);
      }
      metadataCache.clear();
      childrenCache.clear();
    },
    async timeline(report) {
      const key = segment(report.ratingKey);
      const query = [
        `ratingKey=${key}`,
        `key=${segment(`/library/metadata/${report.ratingKey}`)}`,
        `state=${report.state}`,
        `time=${report.timeMs}`,
        `duration=${report.durationMs}`,
      ].join('&');
      const headers = plexHeaders(device, clientId, target.token);
      const response = await options.fetch(`${base}/:/timeline?${query}`, { method: 'POST', headers });
      if (!response.ok) throw new PlexHttpError(response.status);
      if (report.state === 'stopped') {
        metadataCache.clear();
        childrenCache.clear();
      }
    },
    children,
    async nextEpisode(item) {
      return resolveNextEpisode({ children }, item);
    },
    async search(query, signal) {
      try {
        return parseSearchHubs(
          await get(`/hubs/search?query=${segment(query)}&limit=${SEARCH_LIMIT}`, undefined, signal),
        );
      } catch (error) {
        if (error instanceof PlexHttpError && error.status === 404) {
          return { movies: [], shows: [], moreMovies: false, moreShows: false };
        }
        throw error;
      }
    },
  };
}

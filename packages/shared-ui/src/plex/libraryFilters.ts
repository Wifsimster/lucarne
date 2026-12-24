import {
  VF_AUDIO_LANGUAGE,
  type LibraryFilter,
  type LibrarySort,
  type PlexItem,
  type PlexLibraryKind,
} from '@lucarne/plex';
import type { LibraryGenre } from './genres';
import { isWatched } from './watched';

export type WatchedFilter = 'all' | 'unwatched' | 'watched';

export interface LibraryFilters {
  watched: WatchedFilter;
  vf: boolean;
  genre?: LibraryGenre | null;
  sort?: LibrarySort;
}

export const WATCHED_FILTERS: readonly WatchedFilter[] = ['all', 'unwatched', 'watched'];

export const NO_FILTERS: LibraryFilters = { watched: 'all', vf: false };

export const filtersActive = (filters: LibraryFilters): boolean =>
  filters.vf || filters.watched !== 'all' || Boolean(filters.genre);

export function serverFilter(kind: PlexLibraryKind, filters: LibraryFilters): LibraryFilter | undefined {
  const filter: LibraryFilter = {};
  if (kind === 'movie' && filters.vf) filter.audioLanguage = VF_AUDIO_LANGUAGE;
  if (filters.watched !== 'all') filter.unwatched = filters.watched === 'unwatched';
  if (filters.genre) filter.genres = filters.genre.keys;
  if (filters.sort && filters.sort !== 'title') filter.sort = filters.sort;
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function filterByWatched(items: readonly PlexItem[], watched: WatchedFilter): readonly PlexItem[] {
  if (watched === 'all') return items;
  return items.filter((item) => isWatched(item) === (watched === 'watched'));
}

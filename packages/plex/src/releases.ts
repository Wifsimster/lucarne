import { parsePage } from './media.ts';
import type { PlexItem } from './types.ts';

export const PLEX_METADATA = 'https://metadata.provider.plex.tv';
export const RELEASES_PAGE_SIZE = 100;
export const RELEASES_CACHE_TTL_MS = 3600000;
const LATEST_SEASONS = 2;
const SHOW_GUID_RE = /^plex:\/\/show\/([\w-]+)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface EpisodeRelease {
  season: number;
  episode: number;
  date: string;
}

export interface EpisodePlace {
  season: number;
  episode: number;
}

export function showIdOf(guid: string | null | undefined): string | null {
  return SHOW_GUID_RE.exec(guid ?? '')?.[1] ?? null;
}

export function localDay(now: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const isAfter = (release: EpisodeRelease, place: EpisodePlace): boolean =>
  release.season > place.season || (release.season === place.season && release.episode > place.episode);

export function nextRelease(
  releases: readonly EpisodeRelease[],
  today: string,
  after: EpisodePlace | null,
): EpisodeRelease | null {
  const upcoming = releases
    .filter((release) => (after ? release.date >= today && isAfter(release, after) : release.date > today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.season - b.season || a.episode - b.episode);
  return upcoming[0] ?? null;
}

const pagePath = (id: string, offset: number): string =>
  `/library/metadata/${encodeURIComponent(id)}/children` +
  `?X-Plex-Container-Start=${offset}&X-Plex-Container-Size=${RELEASES_PAGE_SIZE}`;

async function lastChildren(get: (path: string) => Promise<unknown>, id: string): Promise<PlexItem[]> {
  const first = parsePage(await get(pagePath(id, 0)), 0);
  if (first.total <= RELEASES_PAGE_SIZE) return first.items;
  const offset = first.total - RELEASES_PAGE_SIZE;
  return parsePage(await get(pagePath(id, offset)), offset).items;
}

export async function loadReleases(get: (path: string) => Promise<unknown>, showId: string): Promise<EpisodeRelease[]> {
  const seasons = (await lastChildren(get, showId))
    .filter((season) => season.type === 'season' && (season.index ?? 0) > 0)
    .sort((a, b) => (b.index ?? 0) - (a.index ?? 0))
    .slice(0, LATEST_SEASONS);
  const lists = await Promise.all(
    seasons.map(async (season) =>
      (await lastChildren(get, season.ratingKey)).flatMap((item): EpisodeRelease[] => {
        const date = item.releaseDate ?? '';
        if (item.type !== 'episode' || item.index === null || !DATE_RE.test(date)) return [];
        return [{ season: season.index ?? 0, episode: item.index, date }];
      }),
    ),
  );
  return lists.flat();
}

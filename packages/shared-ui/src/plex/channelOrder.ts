import type { PlexItem } from '@lucarne/plex';

const FIRST_YEAR = 1900;
const LAST_YEAR = 2999;
const CATALOGUE_GUID = /^(plex:\/\/|com\.plexapp\.agents\.(thetvdb|themoviedb|imdb|hama))/;

const isYear = (index: number | null): boolean => index !== null && index >= FIRST_YEAR && index <= LAST_YEAR;

export function isChannel(item: PlexItem, seasons: readonly PlexItem[]): boolean {
  if (item.type !== 'show' || CATALOGUE_GUID.test(item.guid ?? '')) return false;
  const numbered = seasons.filter((season) => season.index !== 0);
  return numbered.length > 0 && numbered.every((season) => isYear(season.index));
}

const byIndexDown = (a: PlexItem, b: PlexItem): number => (b.index ?? 0) - (a.index ?? 0);

export const newestSeasonsFirst = (seasons: readonly PlexItem[]): PlexItem[] => [...seasons].sort(byIndexDown);

export const newestEpisodesFirst = (episodes: readonly PlexItem[]): PlexItem[] =>
  [...episodes].sort((a, b) => {
    const left = a.releaseDate ?? '';
    const right = b.releaseDate ?? '';
    if (left !== '' && right !== '' && left !== right) return left < right ? 1 : -1;
    return byIndexDown(a, b);
  });

import type { PlexItem } from '@lucarne/plex';

export type HeroRow = 'resume' | 'onDeck' | 'recent';

export interface HeroRows {
  resume: readonly PlexItem[];
  onDeck: readonly PlexItem[];
  recent: readonly PlexItem[];
}

export interface HeroTarget {
  row: HeroRow;
  item: PlexItem;
}

const ROW_ORDER: readonly HeroRow[] = ['resume', 'onDeck', 'recent'];

export function topRow(rows: HeroRows): HeroRow | null {
  return ROW_ORDER.find((row) => rows[row].length > 0) ?? null;
}

export function initialHero(rows: HeroRows): HeroTarget | null {
  const row = topRow(rows);
  return row === null ? null : { row, item: rows[row][0] };
}

export function followsFocus(rows: HeroRows, row: HeroRow): boolean {
  return row !== 'recent' && rows[row].length > 0;
}

export function keepHero(rows: HeroRows, current: HeroTarget | null): HeroTarget | null {
  if (current !== null && (current.row !== 'recent' || topRow(rows) === 'recent')) {
    const item = rows[current.row].find((candidate) => candidate.ratingKey === current.item.ratingKey);
    if (item) return item === current.item ? current : { row: current.row, item };
  }
  return initialHero(rows);
}

export const sameHero = (a: HeroTarget | null, b: HeroTarget | null): boolean =>
  a === b || (a !== null && b !== null && a.row === b.row && a.item === b.item);

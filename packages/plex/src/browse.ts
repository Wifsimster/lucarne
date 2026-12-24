import type { PlexGenre, PlexLetter } from './types.ts';

export type LibrarySort = 'title' | 'added' | 'released' | 'rating';

export const LIBRARY_SORTS: readonly LibrarySort[] = ['title', 'added', 'released', 'rating'];

const SORT_FIELDS: Record<LibrarySort, string> = {
  title: 'titleSort:asc',
  added: 'addedAt:desc',
  released: 'originallyAvailableAt:desc',
  rating: 'audienceRating:desc',
};

export const sortField = (sort: LibrarySort = 'title'): string => SORT_FIELDS[sort];

export const NON_LETTER = '#';
const AFTER_LATIN = 'after';

const MARKS = /[\u0300-\u036f]/g;

const SPECIAL_LETTERS: Readonly<Record<string, string>> = {
  Œ: 'O',
  œ: 'O',
  Æ: 'A',
  æ: 'A',
  Ø: 'O',
  ø: 'O',
  ß: 'S',
  Ð: 'D',
  ð: 'D',
  Đ: 'D',
  đ: 'D',
  Ł: 'L',
  ł: 'L',
  Þ: 'T',
  þ: 'T',
};

export function indexLetter(title: string): string | null {
  const first = Array.from(title.trim())[0];
  if (first === undefined) return null;
  const special = SPECIAL_LETTERS[first];
  if (special) return special;
  const folded = typeof first.normalize === 'function' ? first.normalize('NFKD').replace(MARKS, '') : first;
  const letter = (SPECIAL_LETTERS[folded[0] ?? ''] ?? folded[0] ?? '').toUpperCase();
  return letter >= 'A' && letter <= 'Z' ? letter : NON_LETTER;
}

const GREEK_START = 0x370;
const SYMBOLS_START = 0x2000;
const SYMBOLS_END = 0x2e80;

function sortsAfterLatin(title: string): boolean {
  const code = title.trim().codePointAt(0) ?? 0;
  return code >= GREEK_START && !(code >= SYMBOLS_START && code < SYMBOLS_END);
}

export interface LetterStart {
  letter: string;
  index: number;
}

const order = (bucket: string): number =>
  bucket === NON_LETTER ? 0 : bucket === AFTER_LATIN ? Number.MAX_SAFE_INTEGER : bucket.charCodeAt(0);

export function letterStarts(letters: readonly PlexLetter[], total: number): LetterStart[] {
  const sizes = new Map<string, number>();
  let counted = 0;
  for (const { title, size } of letters) {
    const letter = indexLetter(title);
    if (letter === null) return [];
    const bucket = letter === NON_LETTER && sortsAfterLatin(title) ? AFTER_LATIN : letter;
    sizes.set(bucket, (sizes.get(bucket) ?? 0) + size);
    counted += size;
  }
  if (counted !== total) return [];
  const starts: LetterStart[] = [];
  let index = 0;
  for (const [bucket, size] of [...sizes].sort(([a], [b]) => order(a) - order(b))) {
    if (bucket !== AFTER_LATIN && size > 0) starts.push({ letter: bucket, index });
    index += size;
  }
  return starts;
}

export function letterAt(starts: readonly LetterStart[], index: number): string | null {
  let found: string | null = null;
  for (const start of starts) {
    if (start.index > index) break;
    found = start.letter;
  }
  return found;
}

export function genreQuery(genres: readonly PlexGenre['key'][] | undefined): string {
  return genres && genres.length > 0 ? `&genre=${genres.map(encodeURIComponent).join(',')}` : '';
}

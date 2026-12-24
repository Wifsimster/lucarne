export const SEARCH_LIMIT = 24;
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_DEBOUNCE_MS = 300;
export const SEARCH_TIMEOUT_MS = 8000;
export const SEARCH_SKELETON_MS = 400;
export const SEARCH_MAX_CHARS = 60;

export function normalizeQuery(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, SEARCH_MAX_CHARS).trim();
}

export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘]/g, "'");
}

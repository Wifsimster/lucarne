import { SEARCH_LIMIT } from './search.ts';
import type {
  PlexGenre,
  PlexItem,
  PlexItemType,
  PlexLetter,
  PlexLibrary,
  PlexChapter,
  PlexMarker,
  PlexMedia,
  PlexPage,
  PlexPart,
  PlexSearchResults,
  PlexStreamInfo,
} from './types.ts';

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict => typeof value === 'object' && value !== null && !Array.isArray(value);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const optionalText = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const optionalCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const firstTag = (value: unknown): string | null => {
  const first = asArray(value)[0];
  return isDict(first) ? optionalText(first.tag) : null;
};
const key = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : typeof value === 'number' ? String(value) : null;

const ITEM_TYPES: readonly string[] = ['movie', 'show', 'season', 'episode'];

function container(raw: unknown): Dict {
  if (!isDict(raw) || !isDict(raw.MediaContainer)) throw new Error('Réponse Plex inattendue');
  return raw.MediaContainer;
}

function parseStream(raw: unknown): PlexStreamInfo | null {
  if (!isDict(raw) || typeof raw.streamType !== 'number') return null;
  const stream: PlexStreamInfo = {
    id: optionalCount(raw.id) ?? 0,
    streamType: raw.streamType,
    language: optionalText(raw.language),
    codec: optionalText(raw.codec),
    channels: optionalCount(raw.channels),
    displayTitle: optionalText(raw.displayTitle) ?? optionalText(raw.extendedDisplayTitle),
    selected: raw.selected === true || raw.selected === 1,
  };
  const tag = optionalText(raw.languageTag);
  const code = optionalText(raw.languageCode);
  if (tag) stream.languageTag = tag;
  if (code) stream.languageCode = code;
  const bitDepth = optionalCount(raw.bitDepth);
  const colorTrc = optionalText(raw.colorTrc);
  const profile = optionalText(raw.profile);
  if (bitDepth !== null) stream.bitDepth = bitDepth;
  if (colorTrc) stream.colorTrc = colorTrc;
  if (profile) stream.profile = profile;
  if (raw.DOVIPresent === true || raw.DOVIPresent === 1) stream.dovi = true;
  const streamKey = optionalText(raw.key);
  const format = optionalText(raw.format);
  const title = optionalText(raw.title);
  if (streamKey) stream.key = streamKey;
  if (format) stream.format = format;
  if (title) stream.title = title;
  if (raw.hearingImpaired === true || raw.hearingImpaired === 1) stream.hearingImpaired = true;
  if (raw.default === true || raw.default === 1) stream.default = true;
  if (typeof raw.forced === 'boolean' || typeof raw.forced === 'number' || typeof raw.forced === 'string') {
    stream.forced = raw.forced;
  }
  return stream;
}

function parsePart(raw: unknown): PlexPart | null {
  if (!isDict(raw)) return null;
  return {
    id: optionalCount(raw.id) ?? 0,
    key: optionalText(raw.key),
    duration: optionalCount(raw.duration),
    container: optionalText(raw.container),
    streams: asArray(raw.Stream)
      .map(parseStream)
      .filter((s): s is PlexStreamInfo => s !== null),
  };
}

function parseMedia(raw: unknown): PlexMedia | null {
  if (!isDict(raw)) return null;
  return {
    id: optionalCount(raw.id) ?? 0,
    videoResolution: optionalText(raw.videoResolution),
    container: optionalText(raw.container),
    videoCodec: optionalText(raw.videoCodec),
    audioCodec: optionalText(raw.audioCodec),
    bitrate: optionalCount(raw.bitrate),
    videoProfile: optionalText(raw.videoProfile),
    parts: asArray(raw.Part)
      .map(parsePart)
      .filter((p): p is PlexPart => p !== null),
  };
}

const MARKER_TYPES: readonly string[] = ['intro', 'credits'];

function parseMarker(raw: unknown): PlexMarker | null {
  if (!isDict(raw)) return null;
  const type = text(raw.type);
  const startMs = optionalCount(raw.startTimeOffset);
  const endMs = optionalCount(raw.endTimeOffset);
  if (!MARKER_TYPES.includes(type) || startMs === null || endMs === null) return null;
  if (startMs < 0 || endMs <= startMs) return null;
  return { type: type as PlexMarker['type'], startMs, endMs };
}

export function parseMarkers(raw: unknown): PlexMarker[] {
  return asArray(raw)
    .map(parseMarker)
    .filter((m): m is PlexMarker => m !== null)
    .sort((a, b) => a.startMs - b.startMs);
}

export function parseChapters(raw: unknown): PlexChapter[] {
  const chapters: PlexChapter[] = [];
  for (const entry of asArray(raw)) {
    if (!isDict(entry)) continue;
    const startMs = optionalCount(entry.startTimeOffset);
    if (startMs === null || startMs < 0 || chapters.some((chapter) => chapter.startMs === startMs)) continue;
    chapters.push({ startMs, title: optionalText(entry.tag) });
  }
  return chapters.sort((a, b) => a.startMs - b.startMs);
}

export function parseItem(raw: unknown): PlexItem | null {
  if (!isDict(raw)) return null;
  const ratingKey = key(raw.ratingKey);
  const type = text(raw.type);
  if (!ratingKey || !ITEM_TYPES.includes(type)) return null;
  return {
    ratingKey,
    type: type as PlexItemType,
    title: text(raw.title),
    titleSort: optionalText(raw.titleSort),
    year: optionalCount(raw.year),
    summary: text(raw.summary),
    duration: optionalCount(raw.duration),
    viewOffset: optionalCount(raw.viewOffset),
    viewCount: optionalCount(raw.viewCount) ?? 0,
    thumb: optionalText(raw.thumb),
    art: optionalText(raw.art),
    genre: firstTag(raw.Genre),
    contentRating: optionalText(raw.contentRating),
    index: optionalCount(raw.index),
    parentIndex: optionalCount(raw.parentIndex),
    parentRatingKey: key(raw.parentRatingKey),
    parentTitle: optionalText(raw.parentTitle),
    parentThumb: optionalText(raw.parentThumb),
    grandparentRatingKey: key(raw.grandparentRatingKey),
    grandparentTitle: optionalText(raw.grandparentTitle),
    grandparentThumb: optionalText(raw.grandparentThumb),
    grandparentArt: optionalText(raw.grandparentArt),
    leafCount: optionalCount(raw.leafCount),
    viewedLeafCount: optionalCount(raw.viewedLeafCount),
    childCount: optionalCount(raw.childCount),
    media: asArray(raw.Media)
      .map(parseMedia)
      .filter((m): m is PlexMedia => m !== null),
    markers: parseMarkers(raw.Marker),
    chapters: parseChapters(raw.Chapter),
    guid: optionalText(raw.guid),
    grandparentGuid: optionalText(raw.grandparentGuid),
    releaseDate: optionalText(raw.originallyAvailableAt),
  };
}

function itemsOf(box: Dict): PlexItem[] {
  const direct = asArray(box.Metadata);
  const hubbed = asArray(box.Hub).flatMap((hub) => (isDict(hub) ? asArray(hub.Metadata) : []));
  return [...direct, ...hubbed].map(parseItem).filter((i): i is PlexItem => i !== null);
}

export function parseItems(raw: unknown): PlexItem[] {
  return itemsOf(container(raw));
}

export function parsePage(raw: unknown, offset: number): PlexPage {
  const box = container(raw);
  const items = itemsOf(box);
  const total = optionalCount(box.totalSize) ?? optionalCount(box.size) ?? items.length;
  return { items, total, offset };
}

export function parseMetadata(raw: unknown): PlexItem | null {
  return parseItems(raw)[0] ?? null;
}

export function parseLibraries(raw: unknown): PlexLibrary[] {
  const libraries: PlexLibrary[] = [];
  for (const entry of asArray(container(raw).Directory)) {
    if (!isDict(entry)) continue;
    const libraryKey = key(entry.key);
    const kind = text(entry.type);
    if (!libraryKey || (kind !== 'movie' && kind !== 'show')) continue;
    libraries.push({ key: libraryKey, title: text(entry.title), kind });
  }
  return libraries;
}

const count = (value: unknown): number | null => {
  const parsed = typeof value === 'string' && value !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
};

export function parseLetters(raw: unknown): PlexLetter[] {
  const letters: PlexLetter[] = [];
  for (const entry of asArray(container(raw).Directory)) {
    if (!isDict(entry)) continue;
    const title = optionalText(entry.title);
    const size = count(entry.size);
    if (title !== null && size !== null) letters.push({ title, size });
  }
  return letters;
}

export function parseGenres(raw: unknown): PlexGenre[] {
  const genres: PlexGenre[] = [];
  for (const entry of asArray(container(raw).Directory)) {
    if (!isDict(entry)) continue;
    const genreKey = key(entry.key);
    const title = optionalText(entry.title);
    if (genreKey && title) genres.push({ key: genreKey, title });
  }
  return genres;
}

export function showLevel(item: PlexItem): PlexItem {
  if (item.type === 'episode' && item.grandparentRatingKey) {
    return {
      ...item,
      ratingKey: item.grandparentRatingKey,
      type: 'show',
      title: item.grandparentTitle ?? item.title,
      thumb: item.grandparentThumb ?? item.thumb,
      year: null,
      summary: '',
      duration: null,
      viewOffset: null,
      index: null,
      parentIndex: null,
      leafCount: null,
      viewedLeafCount: null,
      media: [],
    };
  }
  if (item.type === 'season' && item.parentRatingKey) {
    return {
      ...item,
      ratingKey: item.parentRatingKey,
      type: 'show',
      title: item.parentTitle ?? item.title,
      thumb: item.parentThumb ?? item.thumb,
      year: null,
      summary: '',
      index: null,
      leafCount: null,
      viewedLeafCount: null,
      media: [],
    };
  }
  return item;
}

export function dedupe(items: readonly PlexItem[]): PlexItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.ratingKey)) return false;
    seen.add(item.ratingKey);
    return true;
  });
}

export function streamsOf(item: PlexItem): PlexStreamInfo[] {
  const part = item.media[0]?.parts[0];
  return part ? part.streams : [];
}

const SEARCH_REASONS: readonly string[] = ['originalTitle', 'section'];

function searchHubKind(hub: Dict): 'movie' | 'show' | null {
  const type = text(hub.type);
  if (type === 'movie' || type === 'show') return type;
  if (type !== '') return null;
  const identifier = text(hub.hubIdentifier);
  return identifier === 'movie' || identifier === 'show' ? identifier : null;
}

function searchHubItems(hub: Dict, kind: 'movie' | 'show'): { items: PlexItem[]; more: boolean } {
  const seen = new Set<string>();
  const items: PlexItem[] = [];
  for (const raw of asArray(hub.Metadata)) {
    if (!isDict(raw)) continue;
    const reason = optionalText(raw.reason);
    if (reason !== null && !SEARCH_REASONS.includes(reason)) continue;
    const item = parseItem(raw);
    if (!item || item.type !== kind) continue;
    const identity = `${item.type}|${item.title}|${item.year ?? ''}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    items.push(item);
  }
  const more = hub.more === true || hub.more === 1 || items.length > SEARCH_LIMIT;
  return { items: items.slice(0, SEARCH_LIMIT), more };
}

export function parseSearchHubs(raw: unknown): PlexSearchResults {
  const result: PlexSearchResults = { movies: [], shows: [], moreMovies: false, moreShows: false };
  for (const hub of asArray(container(raw).Hub)) {
    if (!isDict(hub)) continue;
    const kind = searchHubKind(hub);
    if (!kind) continue;
    const { items, more } = searchHubItems(hub, kind);
    if (kind === 'movie') {
      result.movies = [...result.movies, ...items].slice(0, SEARCH_LIMIT);
      result.moreMovies = result.moreMovies || more;
    } else {
      result.shows = [...result.shows, ...items].slice(0, SEARCH_LIMIT);
      result.moreShows = result.moreShows || more;
    }
  }
  return result;
}

export interface PlexDevice {
  product: string;
  version: string;
  platform: string;
  platformVersion: string;
  device: string;
  deviceName: string;
}

export interface PlexPin {
  id: number;
  code: string;
  authToken: string | null;
  expiresIn: number;
}

export interface PlexConnection {
  protocol: string;
  address: string;
  port: number;
  uri: string;
  local: boolean;
  relay: boolean;
}

export interface PlexResource {
  name: string;
  clientIdentifier: string;
  provides: string;
  owned: boolean;
  accessToken: string | null;
  connections: PlexConnection[];
}

export interface PlexServer {
  id: string;
  name: string;
  owned: boolean;
  accessToken: string | null;
  connections: PlexConnection[];
}

export interface PlexSession {
  token: string;
  server: {
    id: string;
    name: string;
    uri: string;
    accessToken: string;
    connection?: 'local' | 'remote' | 'relay';
  };
}

export type PlexItemType = 'movie' | 'show' | 'season' | 'episode';

export type PlexLibraryKind = 'movie' | 'show';

export interface PlexLibrary {
  key: string;
  title: string;
  kind: PlexLibraryKind;
}

export interface PlexStreamInfo {
  id: number;
  streamType: number;
  language: string | null;
  languageTag?: string;
  languageCode?: string;
  codec: string | null;
  channels: number | null;
  displayTitle: string | null;
  forced?: boolean | number | string;
  selected: boolean;
  key?: string;
  format?: string;
  hearingImpaired?: boolean;
  default?: boolean;
  title?: string;
  bitDepth?: number;
  colorTrc?: string;
  dovi?: boolean;
  profile?: string;
}

export interface PlexPart {
  id: number;
  key: string | null;
  duration: number | null;
  container: string | null;
  streams: PlexStreamInfo[];
}

export interface PlexMedia {
  id: number;
  videoResolution: string | null;
  container: string | null;
  videoCodec: string | null;
  audioCodec: string | null;
  bitrate: number | null;
  videoProfile: string | null;
  parts: PlexPart[];
}

export type PlexMarkerType = 'intro' | 'credits';

export interface PlexMarker {
  type: PlexMarkerType;
  startMs: number;
  endMs: number;
}

export interface PlexChapter {
  startMs: number;
  title: string | null;
}

export interface PlexItem {
  ratingKey: string;
  type: PlexItemType;
  title: string;
  titleSort?: string | null;
  year: number | null;
  summary: string;
  duration: number | null;
  viewOffset: number | null;
  viewCount: number;
  thumb: string | null;
  art: string | null;
  genre: string | null;
  contentRating: string | null;
  index: number | null;
  parentIndex: number | null;
  parentRatingKey: string | null;
  parentTitle: string | null;
  parentThumb: string | null;
  grandparentRatingKey: string | null;
  grandparentTitle: string | null;
  grandparentThumb: string | null;
  grandparentArt: string | null;
  leafCount: number | null;
  viewedLeafCount: number | null;
  childCount: number | null;
  media: PlexMedia[];
  markers?: PlexMarker[];
  chapters?: PlexChapter[];
  guid?: string | null;
  grandparentGuid?: string | null;
  releaseDate?: string | null;
}

export interface PlexLetter {
  title: string;
  size: number;
}

export interface PlexGenre {
  key: string;
  title: string;
}

export interface PlexPage {
  items: PlexItem[];
  total: number;
  offset: number;
}

export interface PlexServerTarget {
  uri: string;
  token: string;
  connection?: 'local' | 'remote' | 'relay';
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface FetchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type FetchLike = (url: string, init?: FetchInit) => Promise<FetchResponse>;

export interface PlexSearchResults {
  movies: PlexItem[];
  shows: PlexItem[];
  moreMovies: boolean;
  moreShows: boolean;
}

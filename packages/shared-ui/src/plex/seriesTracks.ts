import type { KeyValueStorage, PlexItem, PlexTrack, PlexTracks } from '@lucarne/plex';
import { storage as defaultStorage } from './storage';

export const SERIES_TRACKS_KEY = 'lucarne.tracks.series';
const MAX_SERIES = 200;

export interface TrackTraits {
  language: string | null;
  forced: boolean;
  hearingImpaired: boolean;
  title: string | null;
}

export interface SeriesTrackPreference {
  audio?: TrackTraits;
  subtitle?: TrackTraits | 'none';
}

type Preferences = Record<string, SeriesTrackPreference>;

let cache: Preferences = {};
let loaded: Promise<Preferences> | null = null;

const languageOf = (track: PlexTrack): string | null =>
  (track.languageCode ?? track.language ?? '').toLowerCase() || null;

const traitsOf = (track: PlexTrack): TrackTraits => ({
  language: languageOf(track),
  forced: track.forced,
  hearingImpaired: track.hearingImpaired,
  title: track.title,
});

const isTraits = (value: unknown): value is TrackTraits =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as TrackTraits).forced === 'boolean' &&
  typeof (value as TrackTraits).hearingImpaired === 'boolean';

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const result: Preferences = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue;
      const { audio, subtitle } = value as Record<string, unknown>;
      const pref: SeriesTrackPreference = {};
      if (isTraits(audio)) pref.audio = audio;
      if (subtitle === 'none' || isTraits(subtitle)) pref.subtitle = subtitle;
      if (pref.audio || pref.subtitle) result[key] = pref;
    }
    return result;
  } catch {
    return {};
  }
}

export function seriesKeyOf(item: Pick<PlexItem, 'type' | 'grandparentRatingKey'> | null | undefined): string | null {
  return item && item.type === 'episode' ? item.grandparentRatingKey : null;
}

export function loadSeriesTracks(storage: KeyValueStorage = defaultStorage): Promise<Preferences> {
  if (!loaded) {
    loaded = storage.getItem(SERIES_TRACKS_KEY).then(
      (raw) => {
        cache = { ...parsePreferences(raw), ...cache };
        return cache;
      },
      () => cache,
    );
  }
  return loaded;
}

export function rememberSeriesTracks(
  item: Pick<PlexItem, 'type' | 'grandparentRatingKey'> | null | undefined,
  tracks: PlexTracks,
  choice: { audioId: number | null; subtitleId: number | null },
  storage: KeyValueStorage = defaultStorage,
): void {
  const key = seriesKeyOf(item);
  if (!key) return;
  const audio = tracks.audio.find((track) => track.id === choice.audioId);
  const subtitle = tracks.subtitles.find((track) => track.id === choice.subtitleId);
  const pref: SeriesTrackPreference = { subtitle: subtitle ? traitsOf(subtitle) : 'none' };
  if (audio) pref.audio = traitsOf(audio);
  const rest = Object.entries(cache).filter(([other]) => other !== key);
  cache = Object.fromEntries([[key, pref], ...rest].slice(0, MAX_SERIES));
  storage.setItem(SERIES_TRACKS_KEY, JSON.stringify(cache)).catch(() => undefined);
}

function bestMatch(candidates: readonly PlexTrack[], wanted: TrackTraits): PlexTrack | undefined {
  let best: PlexTrack | undefined;
  let bestScore = -1;
  for (const track of candidates) {
    if (languageOf(track) !== wanted.language) continue;
    const score =
      (track.forced === wanted.forced ? 4 : 0) +
      (track.hearingImpaired === wanted.hearingImpaired ? 2 : 0) +
      (track.title === wanted.title ? 1 : 0);
    if (score > bestScore) {
      best = track;
      bestScore = score;
    }
  }
  return best;
}

export function preferredChoice(
  pref: SeriesTrackPreference | undefined,
  tracks: PlexTracks,
): { audioId: number | null; subtitleId: number | null } {
  let { audioId, subtitleId } = tracks;
  if (!pref) return { audioId, subtitleId };
  if (pref.audio) audioId = bestMatch(tracks.audio, pref.audio)?.id ?? audioId;
  if (pref.subtitle === 'none') subtitleId = null;
  else if (pref.subtitle) subtitleId = bestMatch(tracks.subtitles, pref.subtitle)?.id ?? subtitleId;
  return { audioId, subtitleId };
}

export function withSeriesTracks(
  item: Pick<PlexItem, 'type' | 'grandparentRatingKey'> | null | undefined,
  tracks: PlexTracks | null,
): PlexTracks | null {
  const key = seriesKeyOf(item);
  if (!tracks || !key || !cache[key]) return tracks;
  const choice = preferredChoice(cache[key], tracks);
  if (choice.audioId === tracks.audioId && choice.subtitleId === tracks.subtitleId) return tracks;
  return { ...tracks, ...choice };
}

export async function clearSeriesTracks(storage: KeyValueStorage = defaultStorage): Promise<void> {
  cache = {};
  loaded = Promise.resolve(cache);
  await storage.removeItem(SERIES_TRACKS_KEY).catch(() => undefined);
}

export function resetSeriesTracksForTests(): void {
  cache = {};
  loaded = null;
}

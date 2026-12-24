import {
  NO_SUBTITLE_ID,
  playbackTracks,
  subtitleUrl,
  type PlaybackMode,
  type PlaybackTracks,
  type PlexTrack,
  type PlexTracks,
} from '@lucarne/plex';

export interface TrackChoice {
  audioId: number | null;
  subtitleId: number | null;
}

export type TrackChangeKind = 'none' | 'audio' | 'subtitle-text' | 'subtitle-off' | 'restart';

export function withForcedBurn(tracks: PlexTracks, forced: ReadonlySet<number>): PlexTracks {
  if (forced.size === 0) return tracks;
  return {
    ...tracks,
    subtitles: tracks.subtitles.map((t) => (forced.has(t.id) ? { ...t, delivery: 'burn' as const } : t)),
  };
}

export function burnTextSubtitles(tracks: PlexTracks | null): PlexTracks | null {
  if (!tracks) return tracks;
  return withForcedBurn(tracks, new Set(tracks.subtitles.filter((t) => t.delivery === 'text').map((t) => t.id)));
}

export function choiceOf(tracks: PlexTracks): TrackChoice {
  return { audioId: tracks.audioId, subtitleId: tracks.subtitleId };
}

export function initialPlaybackTracks(tracks: PlexTracks | null): PlaybackTracks {
  if (!tracks) return {};
  const firstAudio = tracks.audio[0]?.id ?? null;
  if (tracks.subtitleId === null && tracks.audioId === firstAudio) return {};
  return playbackTracks(tracks, tracks.audioId, tracks.subtitleId);
}

const subtitleOf = (tracks: PlexTracks, id: number | null): PlexTrack | undefined =>
  id === null || id === NO_SUBTITLE_ID ? undefined : tracks.subtitles.find((t) => t.id === id);

export function changeKind(
  mode: PlaybackMode,
  tracks: PlexTracks,
  before: TrackChoice,
  after: TrackChoice,
): TrackChangeKind {
  const audioChanged = before.audioId !== after.audioId;
  const subtitleChanged = before.subtitleId !== after.subtitleId;
  if (!audioChanged && !subtitleChanged) return 'none';
  const wasBurned = subtitleOf(tracks, before.subtitleId)?.delivery === 'burn';
  const willBurn = subtitleOf(tracks, after.subtitleId)?.delivery === 'burn';
  if (subtitleChanged && (wasBurned || willBurn)) return 'restart';
  if (audioChanged && mode !== 'direct') return 'restart';
  if (audioChanged) return 'audio';
  return after.subtitleId === null ? 'subtitle-off' : 'subtitle-text';
}

export function audioIndexOf(tracks: PlexTracks, id: number | null): number {
  return tracks.audio.findIndex((t) => t.id === id);
}

const LANGUAGE_LETTERS = 2;
const UNKNOWN_LANGUAGE = 'und';

export interface SideSubtitleSource {
  id: number;
  title: string;
  language: string;
  format: 'srt' | 'vtt';
  uri: string;
}

export const sideSubtitleTitle = (id: number): string => `lucarne-${id}`;

export function directChoiceOf(tracks: PlexTracks): TrackChoice {
  const subtitle = subtitleOf(tracks, tracks.subtitleId);
  return { audioId: tracks.audioId, subtitleId: subtitle?.delivery === 'text' ? subtitle.id : null };
}

// Liste fixée pour toute la lecture : react-native-video recharge la source depuis 0 dès que la liste change.
// Seuls les fichiers externes (avec `key`) passent ici : un sous-titre intégré est incrusté.
export function sideSubtitles(tracks: PlexTracks, base: string, token: string): SideSubtitleSource[] {
  const sources: SideSubtitleSource[] = [];
  for (const track of tracks.subtitles) {
    if (track.delivery !== 'text') continue;
    const uri = subtitleUrl(base, track, token);
    if (!uri) continue;
    sources.push({
      id: track.id,
      title: sideSubtitleTitle(track.id),
      language: (track.languageCode ?? UNKNOWN_LANGUAGE).slice(0, LANGUAGE_LETTERS),
      format: track.format === 'vtt' ? 'vtt' : 'srt',
      uri,
    });
  }
  return sources;
}

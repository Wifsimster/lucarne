import type { PlexItem, PlexPart, PlexStreamInfo } from './types.ts';

export const AUDIO_STREAM = 2;
export const SUBTITLE_STREAM = 3;
export const NO_SUBTITLE_ID = 0;

export const TEXT_SUBTITLE_CODECS: readonly string[] = ['srt', 'subrip', 'webvtt', 'vtt'];

export type SubtitleDelivery = 'text' | 'burn';

export interface PlexTrack {
  id: number;
  kind: 'audio' | 'subtitle';
  language: string | null;
  languageCode: string | null;
  title: string | null;
  displayTitle: string | null;
  codec: string | null;
  channels: number | null;
  forced: boolean;
  hearingImpaired: boolean;
  isDefault: boolean;
  selected: boolean;
  key: string | null;
  format: string | null;
  delivery: SubtitleDelivery | null;
}

export interface PlexTracks {
  partId: number;
  audio: PlexTrack[];
  subtitles: PlexTrack[];
  audioId: number | null;
  subtitleId: number | null;
}

export interface PlaybackTracks {
  audioStreamID?: number;
  subtitleStreamID?: number;
  burnSubtitle?: boolean;
  serverAudio?: boolean;
}

const lower = (value: string | null | undefined): string => (value ?? '').toLowerCase();

const isForced = (stream: PlexStreamInfo): boolean =>
  stream.forced === true || stream.forced === 1 || stream.forced === '1';

export function subtitleDelivery(stream: Pick<PlexStreamInfo, 'codec' | 'format' | 'key'>): SubtitleDelivery {
  const codec = lower(stream.format ?? stream.codec);
  const text = TEXT_SUBTITLE_CODECS.includes(codec) || TEXT_SUBTITLE_CODECS.includes(lower(stream.codec));
  return stream.key && text ? 'text' : 'burn';
}

function toTrack(stream: PlexStreamInfo): PlexTrack {
  const subtitle = stream.streamType === SUBTITLE_STREAM;
  return {
    id: stream.id,
    kind: subtitle ? 'subtitle' : 'audio',
    language: stream.language,
    languageCode: stream.languageCode ?? null,
    title: stream.title ?? null,
    displayTitle: stream.displayTitle,
    codec: stream.codec,
    channels: stream.channels,
    forced: isForced(stream),
    hearingImpaired: stream.hearingImpaired === true,
    isDefault: stream.default === true,
    selected: stream.selected,
    key: stream.key ?? null,
    format: stream.format ?? null,
    delivery: subtitle ? subtitleDelivery(stream) : null,
  };
}

export function parseTracks(item: PlexItem, mediaIndex = 0): PlexTracks | null {
  const part = item.media[mediaIndex]?.parts[0];
  if (!part) return null;
  const audio = part.streams.filter((s) => s.streamType === AUDIO_STREAM).map(toTrack);
  const subtitles = part.streams.filter((s) => s.streamType === SUBTITLE_STREAM).map(toTrack);
  if (audio.length === 0 && subtitles.length === 0) return null;
  const audioChoice = audio.find((t) => t.selected) ?? audio.find((t) => t.isDefault) ?? audio[0];
  return {
    partId: part.id,
    audio,
    subtitles,
    audioId: audioChoice?.id ?? null,
    subtitleId: subtitles.find((t) => t.selected)?.id ?? null,
  };
}

export function playbackTracks(tracks: PlexTracks, audioId: number | null, subtitleId: number | null): PlaybackTracks {
  const result: PlaybackTracks = {};
  if (audioId !== null) result.audioStreamID = audioId;
  result.subtitleStreamID = subtitleId ?? NO_SUBTITLE_ID;
  const subtitle = subtitleId === null ? undefined : tracks.subtitles.find((t) => t.id === subtitleId);
  if (subtitle?.delivery === 'burn') result.burnSubtitle = true;
  return result;
}

export function audioStreamOf(part: PlexPart, id: number | undefined): PlexStreamInfo | undefined {
  return id === undefined ? undefined : part.streams.find((s) => s.streamType === AUDIO_STREAM && s.id === id);
}

export function subtitleUrl(base: string, track: PlexTrack, token: string): string | null {
  if (track.delivery !== 'text' || !track.key) return null;
  return `${base.replace(/\/+$/, '')}${track.key}?encoding=utf-8&X-Plex-Token=${encodeURIComponent(token)}`;
}

export interface SelectStreamsRequest {
  partId: number;
  audioStreamID?: number;
  subtitleStreamID?: number;
}

export function selectStreamsQuery(request: SelectStreamsRequest): string {
  const params: string[] = [];
  if (request.audioStreamID !== undefined) params.push(`audioStreamID=${request.audioStreamID}`);
  if (request.subtitleStreamID !== undefined) params.push(`subtitleStreamID=${request.subtitleStreamID}`);
  params.push('allParts=1');
  return params.join('&');
}

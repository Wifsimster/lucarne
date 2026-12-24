import type { FetchLike, PlexDevice, PlexItem, PlexMedia, PlexPart, PlexServerTarget } from './types.ts';
import { plexHeaders } from './client.ts';
import { audioStreamOf, type PlaybackTracks } from './tracks.ts';

export const MAX_DIRECT_BITRATE_KBPS = 20000;
export const RELAY_MAX_KBPS = 1500;

export const DIRECT_CONTAINERS: readonly string[] = ['mp4', 'mov', 'm4v'];
export const DIRECT_VIDEO_CODECS: readonly string[] = ['h264'];
export const DIRECT_AUDIO_CODECS: readonly string[] = ['aac', 'ac3'];
export const DIRECT_VIDEO_BIT_DEPTH = 8;
export const HDR_TRANSFERS: readonly string[] = ['smpte2084', 'arib-std-b67'];

export type RefusalReason = 'no-media' | 'no-part' | 'container' | 'video' | 'audio' | 'hdr' | 'bitrate' | 'subtitles';

export type PlaybackMode = 'direct' | 'directStream' | 'transcode';

export interface MediaFacts {
  container: string;
  video: string;
  audio: string;
  bitrateKbps: number | null;
  resolution: string;
}

export interface PlaybackCaps {
  containers: readonly string[];
  video: readonly string[];
  audio: readonly string[];
  hdr: boolean;
  serverStream: boolean;
  maxDirectKbps?: number;
}

export const BASELINE_CAPS: PlaybackCaps = {
  containers: DIRECT_CONTAINERS,
  video: DIRECT_VIDEO_CODECS,
  audio: DIRECT_AUDIO_CODECS,
  hdr: false,
  serverStream: false,
};

export const ANDROID_TV_CAPS: PlaybackCaps = {
  containers: ['mp4', 'mov', 'm4v', 'mkv'],
  video: ['h264', 'hevc'],
  audio: ['aac', 'ac3', 'eac3', 'mp3', 'flac', 'opus'],
  hdr: false,
  serverStream: true,
};

export const STREAM_CONTAINER = 'mkv';
export const STREAM_AUDIO_CODECS: readonly string[] = ['aac', 'ac3'];
export const STREAM_PROFILE_NAME = 'Generic';
export const TRANSCODE_RESOLUTIONS: readonly string[] = ['sd', '480', '576', '720', '1080'];
export const STREAM_H264_MAX_LEVEL = 41;
export const STREAM_MAX_AUDIO_CHANNELS = 6;
export const MODE_ORDER: readonly PlaybackMode[] = ['direct', 'directStream', 'transcode'];

export interface PlaybackPlan {
  kind: PlaybackMode;
  media: PlexMedia;
  mediaIndex: number;
  part: PlexPart;
  facts: MediaFacts;
}

export type PlaybackDecision = PlaybackPlan | { kind: 'refused'; reason: RefusalReason; facts: MediaFacts | null };

const lower = (value: string | null | undefined): string => (value ?? '').toLowerCase();

export function mediaFacts(media: PlexMedia, audioStreamID?: number): MediaFacts {
  const part = media.parts[0];
  const audioStream =
    (part ? audioStreamOf(part, audioStreamID) : undefined) ??
    part?.streams.find((s) => s.streamType === 2 && s.selected) ??
    part?.streams.find((s) => s.streamType === 2);
  return {
    container: lower(media.container ?? part?.container) || 'inconnu',
    video: lower(media.videoCodec) || 'inconnu',
    audio:
      lower(audioStreamID === undefined ? (media.audioCodec ?? audioStream?.codec) : audioStream?.codec) || 'inconnu',
    bitrateKbps: media.bitrate,
    resolution: lower(media.videoResolution) || 'inconnue',
  };
}

function isHdr(part: PlexPart): boolean {
  const video = part.streams.find((s) => s.streamType === 1);
  return (
    video !== undefined &&
    ((video.bitDepth ?? DIRECT_VIDEO_BIT_DEPTH) > DIRECT_VIDEO_BIT_DEPTH ||
      video.dovi === true ||
      HDR_TRANSFERS.includes(lower(video.colorTrc)))
  );
}

interface Assessment {
  kinds: PlaybackMode[];
  reason: RefusalReason | null;
}

function assess(media: PlexMedia, part: PlexPart, caps: PlaybackCaps, tracks: PlaybackTracks): Assessment {
  const facts = mediaFacts(media, tracks.audioStreamID);
  const codecOk = caps.video.includes(facts.video);
  const hdr = isHdr(part) && !caps.hdr;
  const videoOk = codecOk && !hdr;
  const containerOk = caps.containers.includes(facts.container);
  const audioOk = caps.audio.includes(facts.audio);
  const bitrateOk = media.bitrate === null || media.bitrate <= (caps.maxDirectKbps ?? MAX_DIRECT_BITRATE_KBPS);
  const kinds: PlaybackMode[] = [];
  const burn = tracks.burnSubtitle === true;
  const serverAudio = tracks.serverAudio === true && caps.serverStream;
  if (containerOk && videoOk && audioOk && bitrateOk && !burn && !serverAudio) kinds.push('direct');
  if (caps.serverStream) {
    if (videoOk && bitrateOk && !burn) kinds.push('directStream');
    if (TRANSCODE_RESOLUTIONS.includes(facts.resolution)) kinds.push('transcode');
  }
  if (kinds.length > 0) return { kinds, reason: null };
  if (burn) return { kinds, reason: 'subtitles' };
  if (caps.serverStream) {
    if (!codecOk) return { kinds, reason: 'video' };
    if (hdr) return { kinds, reason: 'hdr' };
    return { kinds, reason: bitrateOk ? 'video' : 'bitrate' };
  }
  if (!containerOk) return { kinds, reason: 'container' };
  if (!codecOk) return { kinds, reason: 'video' };
  if (hdr) return { kinds, reason: 'hdr' };
  if (!audioOk) return { kinds, reason: 'audio' };
  return { kinds, reason: 'bitrate' };
}

export function planPlayback(
  item: PlexItem,
  caps: PlaybackCaps = BASELINE_CAPS,
  tracks: PlaybackTracks = {},
): PlaybackDecision[] {
  if (item.media.length === 0) return [{ kind: 'refused', reason: 'no-media', facts: null }];
  const plans: PlaybackPlan[] = [];
  let first: { reason: RefusalReason; facts: MediaFacts } | null = null;
  item.media.forEach((media, mediaIndex) => {
    const part = media.parts.find((p) => p.key);
    if (!part) return;
    const assessment = assess(media, part, caps, tracks);
    if (assessment.reason !== null) {
      first ??= { reason: assessment.reason, facts: mediaFacts(media, tracks.audioStreamID) };
      return;
    }
    for (const kind of assessment.kinds)
      plans.push({ kind, media, mediaIndex, part, facts: mediaFacts(media, tracks.audioStreamID) });
  });
  if (plans.length === 0) {
    if (first === null) return [{ kind: 'refused', reason: 'no-part', facts: null }];
    const refusal: { reason: RefusalReason; facts: MediaFacts } = first;
    return [{ kind: 'refused', reason: refusal.reason, facts: refusal.facts }];
  }
  return plans
    .map((plan, index) => ({ plan, index }))
    .sort((a, b) => MODE_ORDER.indexOf(a.plan.kind) - MODE_ORDER.indexOf(b.plan.kind) || a.index - b.index)
    .map(({ plan }) => plan);
}

export function decidePlayback(item: PlexItem, caps: PlaybackCaps = BASELINE_CAPS): PlaybackDecision {
  return planPlayback(item, caps)[0] as PlaybackDecision;
}

export const RESUME_END_MARGIN_MS = 5000;

export function resumeStartMs(offsetMs: number, durationMs: number | null): number {
  if (!Number.isFinite(offsetMs) || offsetMs <= 0) return 0;
  if (durationMs !== null && durationMs > 0 && offsetMs >= durationMs - RESUME_END_MARGIN_MS) return 0;
  return Math.round(offsetMs);
}

export function directUrl(target: PlexServerTarget, part: PlexPart): string {
  const base = target.uri.replace(/\/+$/, '');
  return `${base}${part.key}?X-Plex-Token=${encodeURIComponent(target.token)}`;
}

const SECRET_NAME = '[\\w-]*(?:token|auth|key|secret|password)[\\w-]*';
const SECRET_PARAM = new RegExp(`([?&\\s]?${SECRET_NAME}=)[^&\\s"']*`, 'gi');
const SECRET_HEADER = new RegExp(`(\\b${SECRET_NAME}\\s*:\\s*)[^\\s,;"'}]+`, 'gi');
const SECRET_JSON = new RegExp(`("${SECRET_NAME}"\\s*:\\s*)"[^"]*"`, 'gi');

export function redact(text: unknown): string {
  return String(text).replace(SECRET_JSON, '$1"***"').replace(SECRET_PARAM, '$1***').replace(SECRET_HEADER, '$1***');
}

export type ProbeResult = { ok: true; status: number } | { ok: false; status: number | null; message: string };

export const MEDIA_PROBE_TIMEOUT_MS = 8000;

export async function probeUrl(
  fetchImpl: FetchLike,
  url: string,
  device: PlexDevice,
  clientId: string,
  timeoutMs: number = MEDIA_PROBE_TIMEOUT_MS,
): Promise<ProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { ...plexHeaders(device, clientId), Range: 'bytes=0-0' };
    const response = await fetchImpl(url, { headers, signal: controller.signal });
    if (response.ok) return { ok: true, status: response.status };
    return { ok: false, status: response.status, message: `HTTP ${response.status}` };
  } catch (error) {
    const aborted = controller.signal.aborted;
    return {
      ok: false,
      status: null,
      message: aborted ? 'délai dépassé' : redact(error instanceof Error ? error.message : error),
    };
  } finally {
    clearTimeout(timer);
  }
}

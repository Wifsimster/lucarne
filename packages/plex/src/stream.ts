import type { FetchLike, PlexDevice, PlexServerTarget } from './types.ts';
import type { PlaybackTracks } from './tracks.ts';
import { QUALITY_LADDER, type QualityStep } from './quality.ts';
import {
  STREAM_AUDIO_CODECS,
  STREAM_CONTAINER,
  STREAM_PROFILE_NAME,
  STREAM_H264_MAX_LEVEL,
  STREAM_MAX_AUDIO_CHANNELS,
  redact,
  type PlaybackPlan,
} from './playback.ts';

const TRANSCODE_PATH = '/video/:/transcode/universal';

export interface StreamOptions {
  ratingKey: string;
  plan: PlaybackPlan;
  device: PlexDevice;
  clientId: string;
  session: string;
  offsetMs: number;
  audioCodecs?: readonly string[];
  tracks?: PlaybackTracks;
  quality?: QualityStep;
}

export type StreamPrepared =
  | { ok: true; url: string; session: string; code: number }
  | { ok: false; status: number | null; message: string };

export const DECISION_OK_MAX = 1999;

export function profileExtra(plan: PlaybackPlan, audioCodecs: readonly string[] = STREAM_AUDIO_CODECS): string {
  const audio = plan.kind === 'transcode' ? ['aac'] : audioCodecs.length > 0 ? audioCodecs : ['aac'];
  const target = [
    'type=videoProfile',
    'context=streaming',
    'protocol=http',
    `container=${STREAM_CONTAINER}`,
    'videoCodec=h264',
    `audioCodec=${audio.join(',')}`,
  ].join('&');
  const depth = 'scope=videoCodec&scopeName=h264&type=upperBound&name=video.bitDepth&value=8';
  const level = `scope=videoCodec&scopeName=h264&type=upperBound&name=video.level&value=${STREAM_H264_MAX_LEVEL}`;
  const channels = `scope=videoAudioCodec&scopeName=aac&type=upperBound&name=audio.channels&value=${STREAM_MAX_AUDIO_CHANNELS}`;
  return `add-limitation(${depth})+add-limitation(${level})+add-limitation(${channels})+add-transcode-target(${target})`;
}

type Param = [string, string];

const encode = (params: readonly Param[]): string =>
  params.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');

function streamParams(target: PlexServerTarget, options: StreamOptions): string {
  const { plan, device, clientId } = options;
  const copy = plan.kind === 'directStream' ? '1' : '0';
  const params: Param[] = [
    ['path', `/library/metadata/${options.ratingKey}`],
    ['mediaIndex', String(plan.mediaIndex)],
    ['partIndex', '0'],
    ['protocol', 'http'],
    ['offset', String(Math.max(0, Math.floor(options.offsetMs / 1000)))],
    ['directPlay', '0'],
    ['directStream', copy],
    ['directStreamAudio', copy],
    ['session', options.session],
    ['X-Plex-Client-Identifier', clientId],
    ['X-Plex-Product', device.product],
    ['X-Plex-Version', device.version],
    ['X-Plex-Platform', device.platform],
    ['X-Plex-Platform-Version', device.platformVersion],
    ['X-Plex-Device', device.device],
    ['X-Plex-Device-Name', device.deviceName],
    ['X-Plex-Client-Profile-Name', STREAM_PROFILE_NAME],
    ['X-Plex-Client-Profile-Extra', profileExtra(plan, options.audioCodecs)],
    ['X-Plex-Token', target.token],
  ];
  const tracks = options.tracks;
  if (tracks?.audioStreamID !== undefined) params.push(['audioStreamID', String(tracks.audioStreamID)]);
  if (tracks?.subtitleStreamID !== undefined) params.push(['subtitleStreamID', String(tracks.subtitleStreamID)]);
  if (tracks?.burnSubtitle === true) params.push(['subtitles', 'burn']);
  if (plan.kind === 'transcode') {
    const quality = options.quality ?? (QUALITY_LADDER[0] as QualityStep);
    params.push(['maxVideoBitrate', String(quality.maxVideoBitrateKbps)], ['videoResolution', quality.size]);
  }
  return encode(params);
}

const root = (target: PlexServerTarget): string => `${target.uri.replace(/\/+$/, '')}${TRANSCODE_PATH}`;

export function streamUrl(target: PlexServerTarget, options: StreamOptions): string {
  return `${root(target)}/start.${STREAM_CONTAINER}?${streamParams(target, options)}`;
}

export function streamDecisionUrl(target: PlexServerTarget, options: StreamOptions): string {
  return `${root(target)}/decision?${streamParams(target, options)}`;
}

export function streamStopUrl(target: PlexServerTarget, session: string): string {
  return `${root(target)}/stop?${encode([
    ['session', session],
    ['X-Plex-Token', target.token],
  ])}`;
}

export const STREAM_PING_INTERVAL_MS = 20000;

export function streamPingUrl(target: PlexServerTarget, session: string): string {
  return `${root(target)}/ping?${encode([
    ['session', session],
    ['X-Plex-Token', target.token],
  ])}`;
}

interface DecisionBody {
  MediaContainer?: { generalDecisionCode?: number; generalDecisionText?: string };
}

export async function prepareStream(
  fetchImpl: FetchLike,
  target: PlexServerTarget,
  options: StreamOptions,
  timeoutMs: number,
): Promise<StreamPrepared> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(streamDecisionUrl(target, options), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, status: response.status, message: `HTTP ${response.status}` };
    const body = (await response.json()) as DecisionBody;
    const code = body.MediaContainer?.generalDecisionCode;
    if (typeof code !== 'number' || code > DECISION_OK_MAX) {
      const text = body.MediaContainer?.generalDecisionText ?? 'décision refusée';
      return { ok: false, status: response.status, message: redact(`décision ${code ?? 'inconnue'} : ${text}`) };
    }
    return { ok: true, url: streamUrl(target, options), session: options.session, code };
  } catch (error) {
    const message = controller.signal.aborted
      ? 'délai dépassé'
      : redact(error instanceof Error ? error.message : error);
    return { ok: false, status: null, message };
  } finally {
    clearTimeout(timer);
  }
}

export async function stopStream(fetchImpl: FetchLike, target: PlexServerTarget, session: string): Promise<void> {
  try {
    await fetchImpl(streamStopUrl(target, session), {});
  } catch {}
}

export async function pingStream(fetchImpl: FetchLike, target: PlexServerTarget, session: string): Promise<boolean> {
  try {
    const response = await fetchImpl(streamPingUrl(target, session), {});
    return response.ok;
  } catch {
    return false;
  }
}

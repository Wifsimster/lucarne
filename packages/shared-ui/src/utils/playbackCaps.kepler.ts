import { decodingInfo } from '@amazon-devices/react-native-w3cmedia';
import { BASELINE_CAPS, type PlaybackCaps } from '@lucarne/plex';
import { playerLog } from './playerLog';

export const CAPS_PROBE_TIMEOUT_MS = 3000;

const FRAMERATE = 24;
const WIDTH = 1920;
const HEIGHT = 1080;
const VIDEO_BITRATE = 8_000_000;
const AUDIO_BITRATE = 384_000;

const CONTAINERS: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

const VIDEO_CODECS: Record<string, string> = {
  h264: 'avc1.640029',
  hevc: 'hev1.1.6.L120.90',
  av1: 'av01.0.08M.08',
  vp9: 'vp09.00.40.08',
};

const AUDIO_CODECS: Record<string, string> = {
  aac: 'mp4a.40.2',
  ac3: 'ac-3',
  eac3: 'ec-3',
  mp3: 'mp3',
  flac: 'flac',
  opus: 'opus',
};

const PROBE_CONTAINER = 'video/mp4';

type Config = Parameters<typeof decodingInfo>[0];

async function supported(config: Config): Promise<boolean> {
  try {
    const result = await Promise.race([
      decodingInfo(config),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), CAPS_PROBE_TIMEOUT_MS)),
    ]);
    return result?.supported === true;
  } catch {
    return false;
  }
}

const videoConfig = (container: string, codec: string, extra: Record<string, unknown> = {}): Config =>
  ({
    type: 'file',
    video: {
      contentType: `${container}; codecs="${codec}"`,
      width: WIDTH,
      height: HEIGHT,
      bitrate: VIDEO_BITRATE,
      framerate: FRAMERATE,
      ...extra,
    },
  }) as Config;

const audioConfig = (codec: string): Config =>
  ({
    type: 'file',
    audio: {
      contentType: `audio/mp4; codecs="${codec}"`,
      channels: '2',
      bitrate: AUDIO_BITRATE,
      samplerate: 48000,
    },
  }) as Config;

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];

const keep = async (table: Record<string, string>, test: (value: string) => Promise<boolean>): Promise<string[]> => {
  const names = Object.keys(table);
  const results = await Promise.all(names.map((name) => test(table[name] as string)));
  return names.filter((_, index) => results[index]);
};

let cached: Promise<PlaybackCaps> | null = null;

async function probe(): Promise<PlaybackCaps> {
  const reference = VIDEO_CODECS.h264 as string;
  const [video, containers, audio, hdr] = await Promise.all([
    keep(VIDEO_CODECS, async (codec) => {
      const [mp4, mkv] = await Promise.all([
        supported(videoConfig(PROBE_CONTAINER, codec)),
        supported(videoConfig(CONTAINERS.mkv as string, codec)),
      ]);
      return mp4 || mkv;
    }),
    keep(CONTAINERS, (mime) => supported(videoConfig(mime, reference))),
    keep(AUDIO_CODECS, (codec) => supported(audioConfig(codec))),
    supported(
      videoConfig(PROBE_CONTAINER, 'hev1.2.4.L153.B0', {
        width: 3840,
        height: 2160,
        transferFunction: 'pq',
        hdrMetadataType: 'smpteSt2086',
        colorGamut: 'rec2020',
      }),
    ),
  ]);
  const caps: PlaybackCaps = {
    containers: union(BASELINE_CAPS.containers, containers),
    video: union(BASELINE_CAPS.video, video),
    audio: union(BASELINE_CAPS.audio, audio),
    hdr: false,
    serverStream: true,
  };
  playerLog('caps', { containers, video, audio, hdrProbe: hdr, used: caps });
  return caps;
}

export function loadPlaybackCaps(): Promise<PlaybackCaps> {
  cached ??= probe().catch((error: unknown) => {
    playerLog('caps-error', { message: String(error) });
    return { ...BASELINE_CAPS, serverStream: true };
  });
  return cached;
}

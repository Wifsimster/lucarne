import {BASELINE_CAPS, planPlayback} from '@lucarne/plex';
import type {PlaybackCaps} from '@lucarne/plex';

type Config = {
  video?: {contentType: string; transferFunction?: string};
  audio?: {contentType: string};
};

const load = async (
  decodingInfo: (config: Config) => Promise<{supported: boolean}>,
): Promise<PlaybackCaps> => {
  jest.resetModules();
  jest.doMock('@amazon-devices/react-native-w3cmedia', () => ({decodingInfo}));
  const mod = require('@lucarne/shared-ui/src/utils/playbackCaps.kepler');
  return mod.loadPlaybackCaps();
};

const answer =
  (accepted: RegExp) =>
  async (config: Config): Promise<{supported: boolean}> => {
    const type = config.video?.contentType ?? config.audio?.contentType ?? '';
    return {supported: accepted.test(type)};
  };

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('capacités de lecture lues sur la clé (decodingInfo)', () => {
  it('ajoute le conteneur MKV, HEVC et les audios acceptés au profil de départ', async () => {
    const caps = await load(
      answer(
        /x-matroska.*avc1|x-matroska.*hev1|mp4.*avc1|mp4.*hev1|ac-3|ec-3|mp4a/,
      ),
    );
    expect(caps.containers).toEqual(
      expect.arrayContaining(['mp4', 'mov', 'm4v', 'mkv']),
    );
    expect(caps.video).toEqual(expect.arrayContaining(['h264', 'hevc']));
    expect(caps.video).not.toContain('av1');
    expect(caps.audio).toEqual(expect.arrayContaining(['aac', 'ac3', 'eac3']));
    expect(caps.serverStream).toBe(true);
    expect(caps.hdr).toBe(false);
  });

  it('ne retire jamais ce qui a déjà été vu lire sur la clé, même si la sonde refuse tout', async () => {
    const caps = await load(async () => ({supported: false}));
    expect(caps.containers).toEqual(
      expect.arrayContaining([...BASELINE_CAPS.containers]),
    );
    expect(caps.video).toEqual(
      expect.arrayContaining([...BASELINE_CAPS.video]),
    );
    expect(caps.audio).toEqual(
      expect.arrayContaining([...BASELINE_CAPS.audio]),
    );
    expect(caps.containers).not.toContain('mkv');
    expect(caps.serverStream).toBe(true);
  });

  it('revient au profil de départ avec le serveur quand la sonde échoue', async () => {
    const caps = await load(async () => {
      throw new Error('indisponible');
    });
    expect(caps.containers).toEqual([...BASELINE_CAPS.containers]);
    expect(caps.serverStream).toBe(true);
  });

  it('n’attend pas indéfiniment une sonde qui ne répond pas', async () => {
    jest.useFakeTimers();
    try {
      const pending = load(() => new Promise(() => undefined));
      await jest.advanceTimersByTimeAsync(4000);
      const caps = await pending;
      expect(caps.containers).toEqual([...BASELINE_CAPS.containers]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('un MKV H.264 EAC3 passe en lecture directe quand la clé accepte MKV et EAC3, en remux sinon', async () => {
    const item = {
      ratingKey: '1',
      media: [
        {
          id: 1,
          videoResolution: '1080',
          container: 'mkv',
          videoCodec: 'h264',
          audioCodec: 'eac3',
          bitrate: 7000,
          videoProfile: 'high',
          parts: [
            {
              id: 1,
              key: '/library/parts/1/f.mkv',
              duration: 1000,
              container: 'mkv',
              streams: [],
            },
          ],
        },
      ],
    } as never;
    const full = await load(
      answer(/x-matroska.*avc1|mp4.*avc1|ac-3|ec-3|mp4a/),
    );
    expect(planPlayback(item, full).map((p) => p.kind)).toEqual([
      'direct',
      'directStream',
      'transcode',
    ]);
    const noMkv = await load(answer(/mp4.*avc1|ac-3|ec-3|mp4a/));
    expect(planPlayback(item, noMkv).map((p) => p.kind)).toEqual([
      'directStream',
      'transcode',
    ]);
  });
});

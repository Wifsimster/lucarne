import {Platform} from 'react-native';
import {act, renderHook} from '@testing-library/react-native';
import {
  qualityRung,
  resetQualityMemory,
  usePlayback,
} from '@lucarne/shared-ui/src/hooks/usePlayback';
import {underrunMonitorFor} from '@lucarne/shared-ui/src/components/player/underruns';
import {RECOVERY_MAX} from '@lucarne/shared-ui/src/components/player/recovery';
import {
  resetPreferencesForTests,
  setPreference,
} from '@lucarne/shared-ui/src/settings/preferences';
import {
  QUALITY_LADDER,
  RELAY_MAX_KBPS,
  STREAM_PING_INTERVAL_MS,
} from '@lucarne/plex';

const mockApi = {
  metadata: jest.fn(),
  mediaUrl: jest.fn(() => 'https://h/direct'),
  probeMedia: jest.fn(),
  prepareStream: jest.fn(),
  stopStream: jest.fn(async () => undefined),
  pingStream: jest.fn(async () => true),
  target: {uri: 'https://h', token: 't', connection: 'local'} as {
    uri: string;
    token: string;
    connection?: string;
  },
};
const mockLog = jest.fn();
jest.mock('@lucarne/shared-ui/src/utils/playerLog', () => ({
  playerLog: (event: string, data: unknown) => mockLog(event, data),
}));

jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  usePlex: () => ({api: mockApi}),
}));
jest.mock('@lucarne/shared-ui/src/utils/playbackCaps', () => ({
  loadPlaybackCaps: async () => ({
    ...jest.requireActual('@lucarne/plex').BASELINE_CAPS,
    serverStream: true,
  }),
}));

const mkvItem = {
  ratingKey: '900',
  type: 'movie',
  title: 'Titre',
  duration: 6720000,
  viewOffset: null,
  media: [
    {
      id: 1,
      videoResolution: '1080',
      container: 'mkv',
      videoCodec: 'h264',
      audioCodec: 'eac3',
      bitrate: 8000,
      videoProfile: 'high',
      parts: [
        {
          id: 1,
          key: '/library/parts/1/1/file.mkv',
          duration: 6720000,
          container: 'mkv',
          streams: [
            {id: 1, streamType: 1, codec: 'h264', bitDepth: 8, selected: false},
            {id: 2, streamType: 2, codec: 'eac3', channels: 6, selected: true},
          ],
        },
      ],
    },
  ],
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  resetQualityMemory();
  resetPreferencesForTests();
  mockApi.target.connection = 'local';
  mockApi.metadata.mockResolvedValue(mkvItem);
  mockApi.prepareStream.mockImplementation(
    async (request: {session: string}) => ({
      ok: true,
      url: 'https://h/stream',
      session: request.session,
      code: 1000,
    }),
  );
});

const requests = () =>
  mockApi.prepareStream.mock.calls.map(
    (call) =>
      call[0] as {
        plan: {kind: string};
        quality?: {maxVideoBitrateKbps: number; size: string};
        offsetMs: number;
      },
  );

const lastLog = (event: string) =>
  mockLog.mock.calls.filter((call) => call[0] === event).pop()?.[1] as
    | Record<string, unknown>
    | undefined;

const withMedia = (overrides: Record<string, unknown>) => ({
  ...mkvItem,
  media: [{...mkvItem.media[0], ...overrides}],
});
const withStreams = (overrides: Record<string, unknown>, extra: object[]) => {
  const item = withMedia(overrides);
  const part = item.media[0]!.parts[0]!;
  item.media[0] = {
    ...item.media[0]!,
    parts: [{...part, streams: [...part.streams, ...extra]}],
  } as never;
  return item;
};

describe('usePlayback', () => {
  it('arrête le flux préparé quand le hook est démonté avant la fin de prepareStream', async () => {
    let resolvePrepared: (value: unknown) => void = () => undefined;
    mockApi.prepareStream.mockImplementation(
      () => new Promise((resolve) => (resolvePrepared = resolve)),
    );
    const {unmount} = renderHook(() => usePlayback('900'));
    await flush();
    expect(mockApi.prepareStream).toHaveBeenCalledTimes(1);
    const session = (
      mockApi.prepareStream.mock.calls[0] as unknown as [{session: string}]
    )[0].session;
    unmount();
    await act(async () => {
      resolvePrepared({ok: true, url: 'https://h/stream', session, code: 1000});
      await Promise.resolve();
    });
    expect(mockApi.stopStream).toHaveBeenCalledWith(session);
  });

  it('en copie directe, une sonde périmée ne remplace pas l’arrêt du flux de la reprise suivante', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({container: 'mp4', audioCodec: 'aac', bitrate: 2000}),
    );
    const probes: Array<(value: unknown) => void> = [];
    mockApi.probeMedia.mockImplementation(
      () =>
        new Promise((resolve) => {
          probes.push(resolve);
        }),
    );
    const {result, unmount} = renderHook(() => usePlayback('900'));
    await flush();
    await act(async () => {
      probes[0]({ok: true, status: 200});
      await Promise.resolve();
    });
    expect(result.current.status).toBe('ready');
    const ready = result.current as {
      recover: (positionMs: number, reason: string, playedS: number) => boolean;
      degrade: (positionMs: number, reason: string) => boolean;
    };
    act(() => {
      ready.recover(90000, 'device', 0);
    });
    await flush();
    expect(probes).toHaveLength(2);
    let degraded = false;
    act(() => {
      degraded = ready.degrade(90000, 'underruns');
    });
    expect(degraded).toBe(true);
    await flush();
    expect(mockApi.prepareStream).toHaveBeenCalledTimes(1);
    const live = (
      mockApi.prepareStream.mock.calls[0] as unknown as [{session: string}]
    )[0].session;
    await act(async () => {
      probes[1]({ok: true, status: 200});
      await Promise.resolve();
      await Promise.resolve();
    });
    unmount();
    expect(mockApi.stopStream).toHaveBeenCalledWith(live);
  });

  it('en copie directe, ne rend rien de prêt quand le hook est démonté avant la fin de la sonde', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({container: 'mp4', audioCodec: 'aac', bitrate: 2000}),
    );
    let resolveProbe: (value: unknown) => void = () => undefined;
    mockApi.probeMedia.mockImplementation(
      () => new Promise((resolve) => (resolveProbe = resolve)),
    );
    const {result, unmount} = renderHook(() => usePlayback('900'));
    await flush();
    expect(mockApi.probeMedia).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      resolveProbe({ok: true, status: 200});
      await Promise.resolve();
    });
    expect(result.current.status).toBe('loading');
    expect(mockApi.prepareStream).not.toHaveBeenCalled();
  });

  it('une nouvelle lecture repart d’un moniteur de coupures vide', async () => {
    const before = underrunMonitorFor('900', 'transcode');
    before.note(0);
    before.note(1000);
    const {unmount} = renderHook(() => usePlayback('900'));
    await flush();
    const after = underrunMonitorFor('900', 'transcode');
    expect(after).not.toBe(before);
    expect(after.note(2000)).toBe(false);
    unmount();
  });

  it('un changement de palier repart d’un moniteur de coupures vide', async () => {
    const {result, unmount} = renderHook(() => usePlayback('900'));
    await flush();
    const monitor = underrunMonitorFor('900', 'transcode');
    monitor.note(0);
    monitor.note(1000);
    const ready = result.current as {
      degrade: (positionMs: number, reason: string) => boolean;
    };
    act(() => {
      ready.degrade(90000, 'underruns');
    });
    await flush();
    expect(underrunMonitorFor('900', 'transcode')).not.toBe(monitor);
    unmount();
  });

  it('arrête la session quand la décision serveur échoue', async () => {
    mockApi.prepareStream.mockResolvedValue({
      ok: false,
      status: 200,
      message: 'refusée',
    });
    renderHook(() => usePlayback('900'));
    await flush();
    await flush();
    expect(mockApi.prepareStream).toHaveBeenCalled();
    expect(mockApi.stopStream).toHaveBeenCalledTimes(
      mockApi.prepareStream.mock.calls.length,
    );
  });

  it('arrête le flux au démontage quand il est prêt', async () => {
    mockApi.prepareStream.mockImplementation(
      async (request: {session: string}) => ({
        ok: true,
        url: 'https://h/stream',
        session: request.session,
        code: 1000,
      }),
    );
    const {result, unmount} = renderHook(() => usePlayback('900'));
    await flush();
    expect(result.current.status).toBe('ready');
    unmount();
    expect(mockApi.stopStream).toHaveBeenCalledTimes(1);
  });

  describe('en flux serveur', () => {
    const prepare = () =>
      mockApi.prepareStream.mockImplementation(
        async (request: {session: string}) => ({
          ok: true,
          url: `https://h/stream?session=${request.session}`,
          session: request.session,
          code: 1000,
        }),
      );

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('envoie un ping de session toutes les 20 s, jusqu’à l’arrêt', async () => {
      prepare();
      const {result, unmount} = renderHook(() => usePlayback('900'));
      await flush();
      expect(result.current.status).toBe('ready');
      const session = (
        mockApi.prepareStream.mock.calls[0] as unknown as [{session: string}]
      )[0].session;
      expect(mockApi.pingStream).not.toHaveBeenCalled();
      act(() => {
        jest.advanceTimersByTime(STREAM_PING_INTERVAL_MS * 2);
      });
      expect(mockApi.pingStream).toHaveBeenCalledTimes(2);
      expect(mockApi.pingStream).toHaveBeenCalledWith(session);
      unmount();
      act(() => {
        jest.advanceTimersByTime(STREAM_PING_INTERVAL_MS * 3);
      });
      expect(mockApi.pingStream).toHaveBeenCalledTimes(2);
    });

    it('recover relance le même plan à la position, avec une nouvelle session, et arrête l’ancienne', async () => {
      prepare();
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      expect(result.current.status).toBe('ready');
      const first = (
        mockApi.prepareStream.mock.calls[0] as unknown as [{session: string}]
      )[0].session;
      const ready = result.current as {
        recover: (
          positionMs: number,
          reason: string,
          playedS: number,
        ) => boolean;
      };
      let ok = false;
      act(() => {
        ok = ready.recover(90000, 'device', 0);
      });
      expect(ok).toBe(true);
      await flush();
      expect(mockApi.stopStream).toHaveBeenCalledWith(first);
      const calls = mockApi.prepareStream.mock.calls as unknown as Array<
        [{session: string; offsetMs: number; plan: {kind: string}}]
      >;
      expect(calls).toHaveLength(2);
      expect(calls[1][0].offsetMs).toBe(90000);
      expect(calls[1][0].plan.kind).toBe(calls[0][0].plan.kind);
      expect(calls[1][0].session).not.toBe(first);
      expect(result.current.status).toBe('ready');
    });

    it('deux reprises dont les réponses arrivent à l’envers : au démontage la session vivante est arrêtée et les pings cessent', async () => {
      const resolvers: Array<() => void> = [];
      let calls = 0;
      mockApi.prepareStream.mockImplementation((request: {session: string}) => {
        calls += 1;
        const answer = {
          ok: true,
          url: `https://h/stream?session=${request.session}`,
          session: request.session,
          code: 1000,
        };
        if (calls === 1) return Promise.resolve(answer);
        return new Promise((resolve) => resolvers.push(() => resolve(answer)));
      });
      const {result, unmount} = renderHook(() => usePlayback('900'));
      await flush();
      const ready = result.current as {
        recover: (
          positionMs: number,
          reason: string,
          playedS: number,
        ) => boolean;
      };
      act(() => {
        ready.recover(90000, 'device', 0);
        ready.recover(90000, 'device', 0);
      });
      await flush();
      const sessions = (
        mockApi.prepareStream.mock.calls as unknown as Array<
          [{session: string}]
        >
      ).map((call) => call[0].session);
      expect(sessions).toHaveLength(3);
      const live = sessions[2];
      const stale = sessions[1];
      await act(async () => {
        resolvers[1]();
        await Promise.resolve();
        await Promise.resolve();
      });
      await act(async () => {
        resolvers[0]();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(mockApi.stopStream).toHaveBeenCalledWith(stale);
      unmount();
      expect(mockApi.stopStream).toHaveBeenCalledWith(live);
      mockApi.pingStream.mockClear();
      act(() => {
        jest.advanceTimersByTime(STREAM_PING_INTERVAL_MS * 3);
      });
      expect(mockApi.pingStream).not.toHaveBeenCalled();
    });

    it('recover refuse après RECOVERY_MAX reprises sur la même position', async () => {
      prepare();
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      const outcomes: boolean[] = [];
      for (let i = 0; i < RECOVERY_MAX + 1; i += 1) {
        const ready = result.current as {
          recover: (
            positionMs: number,
            reason: string,
            playedS: number,
          ) => boolean;
        };
        act(() => {
          outcomes.push(ready.recover(90000, 'device', 0));
        });
        await flush();
      }
      expect(outcomes).toEqual([true, true, true, false]);
    });
  });
  describe('sous-titre texte gardé par Plex', () => {
    const withSrt = (key?: string) => {
      return withStreams({}, [
        {
          id: 9,
          streamType: 3,
          codec: 'srt',
          selected: true,
          ...(key ? {key} : {}),
        },
      ]);
    };
    const original = Platform.OS;
    afterEach(() => {
      Object.defineProperty(Platform, 'OS', {value: original});
    });

    it('intégré au fichier : incrusté (le serveur répond 501 à /library/streams), transcodage', async () => {
      mockApi.metadata.mockResolvedValue(withSrt());
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      expect(result.current.status).toBe('ready');
      expect(requests()[0]?.plan.kind).toBe('transcode');
      if (result.current.status === 'ready') {
        expect(result.current.tracks?.subtitles[0]?.delivery).toBe('burn');
      }
    });

    it('fichier externe : livré en texte sans transcodage', async () => {
      mockApi.metadata.mockResolvedValue(withSrt('/library/streams/9'));
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      expect(requests()[0]?.plan.kind).toBe('directStream');
      if (result.current.status === 'ready') {
        expect(result.current.tracks?.subtitles[0]?.delivery).toBe('text');
      }
    });

    it('l’incrustation survit à un palier de qualité en moins', async () => {
      mockApi.metadata.mockResolvedValue(
        withStreams({videoCodec: 'hevc', bitrate: 12000}, [
          {id: 9, streamType: 3, codec: 'srt', key: '/library/streams/9'},
        ]),
      );
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      const ready = result.current as {
        applyTracks: (t: object, p: number) => boolean;
        degrade: (p: number, r: string) => boolean;
      };
      act(() => {
        ready.applyTracks({subtitleStreamID: 9, burnSubtitle: true}, 5000);
      });
      await flush();
      const asked = () =>
        mockApi.prepareStream.mock.calls.map(
          (call) => (call[0] as {tracks?: {burnSubtitle?: boolean}}).tracks,
        );
      expect(asked().pop()).toEqual({subtitleStreamID: 9, burnSubtitle: true});
      const count = mockApi.prepareStream.mock.calls.length;
      act(() => {
        (
          result.current as {degrade: (p: number, r: string) => boolean}
        ).degrade(6000, 'underruns');
      });
      await flush();
      expect(mockApi.prepareStream.mock.calls.length).toBe(count + 1);
      expect(asked().pop()).toEqual({subtitleStreamID: 9, burnSubtitle: true});
    });

    it('sur le web, un fichier externe reste incrusté : le lecteur web ignore les sous-titres à part', async () => {
      Object.defineProperty(Platform, 'OS', {value: 'web'});
      mockApi.metadata.mockResolvedValue(withSrt('/library/streams/9'));
      const {result} = renderHook(() => usePlayback('900'));
      await flush();
      expect(requests()[0]?.plan.kind).toBe('transcode');
      if (result.current.status === 'ready') {
        expect(result.current.tracks?.subtitles[0]?.delivery).toBe('burn');
      }
    });
  });

  it('en direct, une piste DTS demande le serveur, une piste AAC non', async () => {
    mockApi.probeMedia.mockResolvedValue({ok: true, status: 206});
    mockApi.metadata.mockResolvedValue(
      withStreams({container: 'mp4', audioCodec: 'aac'}, [
        {id: 3, streamType: 2, codec: 'aac', channels: 2, selected: false},
        {id: 4, streamType: 2, codec: 'dca', channels: 6, selected: false},
      ]),
    );
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    const playback = result.current;
    if (playback.status !== 'ready') throw new Error(playback.status);
    expect(playback.mode).toBe('direct');
    expect(playback.needsServer({audioStreamID: 3})).toBe(false);
    expect(playback.needsServer({audioStreamID: 4})).toBe(true);
  });

  describe('sur Android TV, pistes choisies pendant une lecture directe', () => {
    const srt = {
      id: 5,
      streamType: 3,
      codec: 'srt',
      format: 'srt',
      key: '/library/streams/5',
      selected: false,
    };
    const dts = {id: 9, streamType: 2, codec: 'dts', channels: 6};
    const directItem = () =>
      withStreams({container: 'mp4', audioCodec: 'aac'}, [
        {id: 3, streamType: 2, codec: 'aac', channels: 2},
        dts,
        srt,
      ]);
    type Direct = {
      status: string;
      mode: string;
      needsServer: (t: object) => boolean;
      keepTracks: (t: object) => void;
      applyTracks: (t: object, p: number) => boolean;
      fallback: (p: number, r: string) => boolean;
    };
    const openDirect = async (item: object) => {
      mockApi.metadata.mockResolvedValue(item);
      mockApi.probeMedia.mockResolvedValue({ok: true, status: 206});
      const hook = renderHook(() => usePlayback('900'));
      await flush();
      expect(hook.result.current).toMatchObject({
        status: 'ready',
        mode: 'direct',
      });
      return hook.result.current as unknown as Direct;
    };
    const sent = () =>
      mockApi.prepareStream.mock.calls.map(
        (call) => call[0] as {plan: {kind: string}; tracks: object},
      );

    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'android');
    });
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('un sous-titre externe affiché est incrusté quand la piste DTS passe par le serveur', async () => {
      const direct = await openDirect(directItem());
      act(() => {
        expect(
          direct.applyTracks({audioStreamID: 9, subtitleStreamID: 5}, 60000),
        ).toBe(true);
      });
      await flush();
      expect(sent()[0]).toMatchObject({
        plan: {kind: 'transcode'},
        tracks: {audioStreamID: 9, subtitleStreamID: 5, burnSubtitle: true},
      });
    });

    it('un repli garde la piste audio et le sous-titre choisis sans relance', async () => {
      const direct = await openDirect(directItem());
      act(() => {
        direct.keepTracks({audioStreamID: 3, subtitleStreamID: 5});
        expect(direct.fallback(60000, 'player-error')).toBe(true);
      });
      await flush();
      expect(sent()[0]).toMatchObject({
        plan: {kind: 'transcode'},
        tracks: {audioStreamID: 3, subtitleStreamID: 5, burnSubtitle: true},
      });
    });

    it('un repli sans sous-titre essaie encore la copie, avec la piste choisie', async () => {
      const direct = await openDirect(directItem());
      act(() => {
        direct.keepTracks({audioStreamID: 3, subtitleStreamID: 0});
        expect(direct.fallback(60000, 'player-error')).toBe(true);
      });
      await flush();
      expect(sent()[0]).toMatchObject({
        plan: {kind: 'directStream'},
        tracks: {audioStreamID: 3, subtitleStreamID: 0},
      });
    });

    it('une autre version du film ne fait pas croire qu’une piste DTS se lit en direct', async () => {
      const item = directItem();
      const second = withMedia({id: 2, container: 'mp4', audioCodec: 'aac'});
      item.media.push({
        ...second.media[0]!,
        parts: [
          {
            ...second.media[0]!.parts[0]!,
            id: 2,
            key: '/library/parts/2/1/file.mp4',
            streams: [
              {
                id: 21,
                streamType: 1,
                codec: 'h264',
                bitDepth: 8,
                selected: false,
              },
              {
                id: 22,
                streamType: 2,
                codec: 'aac',
                channels: 2,
                selected: true,
              },
            ],
          },
        ],
      } as never);
      const direct = await openDirect(item);
      const request = {audioStreamID: 9, subtitleStreamID: 0};
      expect(direct.needsServer(request)).toBe(true);
      act(() => {
        expect(direct.applyTracks(request, 60000)).toBe(true);
      });
      await flush();
      expect(sent()[0]).toMatchObject({
        plan: {kind: 'directStream', mediaIndex: 0},
      });
    });
  });

  it('copie la vidéo tant que le fichier tient, sans palier de qualité', async () => {
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    expect(result.current.status).toBe('ready');
    expect(requests()[0]?.plan.kind).toBe('directStream');
    expect(requests()[0]?.quality).toBeUndefined();
    expect(lastLog('decision')).toMatchObject({
      mode: 'directStream',
      connection: 'local',
      bitrateKbps: 8000,
    });
  });

  it('commence un transcodage au palier prévu pour la clé et le journalise', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    renderHook(() => usePlayback('900'));
    await flush();
    const first = requests()[0];
    expect(first?.plan.kind).toBe('transcode');
    expect(first?.quality).toEqual(QUALITY_LADDER[2]);
    expect(lastLog('decision')).toMatchObject({
      mode: 'transcode',
      connection: 'local',
      bitrateKbps: QUALITY_LADDER[2]?.maxVideoBitrateKbps,
    });
  });

  it('descend d’un palier à la position courante, sans changer de mode', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const {result} = renderHook(() => usePlayback('900', 600000));
    await flush();
    const ready = result.current as {
      degrade: (positionMs: number, reason: string) => boolean;
    };
    let accepted = false;
    act(() => {
      accepted = ready.degrade(754000, 'underruns');
    });
    await flush();
    expect(accepted).toBe(true);
    const calls = requests();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.plan.kind).toBe('transcode');
    expect(calls[1]?.quality).toEqual(QUALITY_LADDER[3]);
    expect(calls[1]?.offsetMs).toBe(754000);
    expect(mockApi.stopStream).toHaveBeenCalledTimes(1);
    expect(lastLog('quality')).toMatchObject({
      reason: 'underruns',
      from: QUALITY_LADDER[2]?.label,
      to: QUALITY_LADDER[3]?.label,
      positionS: 754,
    });
  });

  it('refuse de descendre sous le dernier palier', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    const results: boolean[] = [];
    for (let i = 0; i < 4; i += 1) {
      const ready = result.current as {
        status: string;
        degrade: (positionMs: number, reason: string) => boolean;
      };
      act(() => {
        results.push(ready.degrade(1000, 'underruns'));
      });
      await flush();
    }
    expect(results).toEqual([true, false, false, false]);
    expect(qualityRung()).toBe(QUALITY_LADDER.length - 1);
  });

  it('passe de la copie au transcodage sous le débit du fichier quand elle sature', async () => {
    mockApi.metadata.mockResolvedValue(withMedia({bitrate: 2400}));
    const {result} = renderHook(() => usePlayback('900', 300000));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('directStream');
    const ready = result.current as {
      degrade: (positionMs: number, reason: string) => boolean;
    };
    act(() => {
      expect(ready.degrade(321000, 'underruns')).toBe(true);
    });
    await flush();
    const second = requests()[1];
    expect(second?.plan.kind).toBe('transcode');
    expect(second?.quality?.maxVideoBitrateKbps).toBeLessThanOrEqual(1920);
    expect(second?.offsetMs).toBe(321000);
  });

  it('refuse de descendre quand aucun transcodage n’est possible', async () => {
    mockApi.metadata.mockResolvedValue(withMedia({videoResolution: '4k'}));
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    const ready = result.current as {
      degrade: (positionMs: number, reason: string) => boolean;
    };
    expect(ready.degrade(1000, 'underruns')).toBe(false);
  });

  it('retient le palier appris pour la lecture suivante, et le reprend à la relance', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const first = renderHook(() => usePlayback('900'));
    await flush();
    act(() => {
      (
        first.result.current as {degrade: (p: number, r: string) => boolean}
      ).degrade(1000, 'underruns');
    });
    await flush();
    first.unmount();
    mockApi.prepareStream.mockClear();
    renderHook(() => usePlayback('901'));
    await flush();
    expect(requests()[0]?.quality).toEqual(QUALITY_LADDER[3]);
  });

  it('une lecture stable remonte le palier pour la prochaine relance seulement', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    act(() => {
      (result.current as {degrade: (p: number, r: string) => boolean}).degrade(
        1000,
        'underruns',
      );
    });
    await flush();
    expect(requests()).toHaveLength(2);
    act(() => {
      (result.current as {noteStable: (s: number) => void}).noteStable(10000);
    });
    await flush();
    expect(requests()).toHaveLength(2);
    expect(qualityRung()).toBe(2);
    const ready = result.current as {restartAt: (p: number) => void};
    act(() => ready.restartAt(5000));
    await flush();
    expect(requests()[2]?.quality).toEqual(QUALITY_LADDER[2]);
  });

  it('sur un relais, ne copie pas un fichier au-dessus du plafond et part du palier le plus bas', async () => {
    mockApi.target.connection = 'relay';
    renderHook(() => usePlayback('900'));
    await flush();
    const first = requests()[0];
    expect(first?.plan.kind).toBe('transcode');
    expect(first?.quality?.maxVideoBitrateKbps).toBeLessThanOrEqual(
      RELAY_MAX_KBPS,
    );
    expect(lastLog('decision')).toMatchObject({connection: 'relay'});
  });

  it('sur un relais, copie encore un fichier sous le plafond', async () => {
    mockApi.target.connection = 'relay';
    mockApi.metadata.mockResolvedValue(withMedia({bitrate: 1200}));
    renderHook(() => usePlayback('900'));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('directStream');
  });

  it('journalise une connexion inconnue quand la session n’en garde pas le genre', async () => {
    delete mockApi.target.connection;
    renderHook(() => usePlayback('900'));
    await flush();
    expect(lastLog('decision')).toMatchObject({connection: 'inconnue'});
  });
  it('après une lecture stable, descend depuis le palier qui joue et non depuis le palier remonté', async () => {
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    const playing = requests()[0]?.quality;
    expect(playing).toEqual(QUALITY_LADDER[2]);
    act(() => {
      (result.current as {noteStable: (s: number) => void}).noteStable(300);
    });
    expect(qualityRung()).toBe(1);
    act(() => {
      (result.current as {degrade: (p: number, r: string) => boolean}).degrade(
        301000,
        'underruns',
      );
    });
    await flush();
    const lowered = requests()[1]?.quality;
    expect(lowered).toEqual(QUALITY_LADDER[3]);
    expect(lowered?.maxVideoBitrateKbps).toBeLessThan(
      playing?.maxVideoBitrateKbps ?? 0,
    );
    expect(lastLog('quality')).toMatchObject({
      from: QUALITY_LADDER[2]?.label,
      to: QUALITY_LADDER[3]?.label,
    });
  });

  it('un fichier de 4648 kbit/s copié qui sature passe directement au transcodage 720p 2 Mbit/s', async () => {
    mockApi.metadata.mockResolvedValue(withMedia({bitrate: 4648}));
    const {result} = renderHook(() => usePlayback('900', 120000));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('directStream');
    act(() => {
      expect(
        (
          result.current as {degrade: (p: number, r: string) => boolean}
        ).degrade(121000, 'underruns'),
      ).toBe(true);
    });
    await flush();
    const second = requests()[1];
    expect(second?.plan.kind).toBe('transcode');
    expect(second?.quality).toEqual(QUALITY_LADDER[2]);
    expect(second?.quality?.maxVideoBitrateKbps).toBe(2000);
    expect(second?.quality?.size).toBe('1280x720');
    expect(requests()).toHaveLength(2);
  });

  it('sur un relais, une lecture stable ne remonte pas au-dessus du plafond', async () => {
    mockApi.target.connection = 'relay';
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const {result} = renderHook(() => usePlayback('900'));
    await flush();
    expect(requests()[0]?.quality?.maxVideoBitrateKbps).toBeLessThanOrEqual(
      RELAY_MAX_KBPS,
    );
    const rung = qualityRung();
    act(() => {
      (result.current as {noteStable: (s: number) => void}).noteStable(600);
    });
    expect(qualityRung()).toBe(rung);
  });

  it('après le passage d’un relais à une connexion locale, repart du palier de départ', async () => {
    mockApi.target.connection = 'relay';
    mockApi.metadata.mockResolvedValue(
      withMedia({videoCodec: 'hevc', bitrate: 12000}),
    );
    const first = renderHook(() => usePlayback('900'));
    await flush();
    expect(qualityRung()).toBe(3);
    first.unmount();
    mockApi.target.connection = 'local';
    mockApi.prepareStream.mockClear();
    renderHook(() => usePlayback('901'));
    await flush();
    expect(requests()[0]?.quality).toEqual(QUALITY_LADDER[2]);
  });

  it('la qualité maximale choisie dans Réglages plafonne la lecture', async () => {
    const storage = {
      getItem: async () => null,
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    await setPreference('quality', '480', storage);
    const first = renderHook(() => usePlayback('900'));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('transcode');
    expect(requests()[0]?.quality).toEqual(QUALITY_LADDER[3]);
    first.unmount();
    await setPreference('quality', 'auto', storage);
    mockApi.prepareStream.mockClear();
    renderHook(() => usePlayback('900'));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('directStream');
  });

  it('sans transcodage possible, la qualité choisie n’empêche pas de lire', async () => {
    await setPreference('quality', '480', {
      getItem: async () => null,
      setItem: async () => undefined,
      removeItem: async () => undefined,
    });
    mockApi.metadata.mockResolvedValue(withMedia({videoResolution: '4k'}));
    renderHook(() => usePlayback('900'));
    await flush();
    expect(requests()[0]?.plan.kind).toBe('directStream');
  });
});

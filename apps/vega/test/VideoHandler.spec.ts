import {VideoHandler} from '@lucarne/shared-ui/src/utils/VideoHandler.kepler';

jest.mock('@amazon-devices/react-native-w3cmedia', () => ({
  VideoPlayer: jest.fn(),
  VTTCue: jest.fn(function (
    this: Record<string, unknown>,
    startTime: number,
    endTime: number,
    text: string,
  ) {
    this.startTime = startTime;
    this.endTime = endTime;
    this.text = text;
  }),
  KeplerVideoSurfaceView: 'View',
  KeplerCaptionsView: 'View',
}));

interface FakeTrack {
  mode: string;
  cues: unknown[];
  addCue: jest.Mock;
  removeCue: jest.Mock;
}

const makeTrack = (): FakeTrack => {
  const track: FakeTrack = {
    mode: 'disabled',
    cues: [],
    addCue: jest.fn((cue: unknown) => {
      track.cues.push(cue);
    }),
    removeCue: jest.fn((cue: unknown) => {
      track.cues = track.cues.filter((c) => c !== cue);
    }),
  };
  return track;
};

const makeVideo = (sync: () => string = () => 'success') => {
  const tracks: FakeTrack[] = [];
  return {
    tracks,
    seeking: false,
    pause: jest.fn(),
    removeEventListener: jest.fn(),
    addEventListener: jest.fn(),
    deinitializeSync: jest.fn(sync),
    deinitialize: jest.fn(() => Promise.resolve()),
    addTextTrack: jest.fn(() => {
      const track = makeTrack();
      tracks.push(track);
      return track;
    }),
  };
};

const callbacks = () => ({
  onMetadata: jest.fn(),
  onTime: jest.fn(),
  onBuffering: jest.fn(),
  onPlayingChange: jest.fn(),
  onFirstFrame: jest.fn(),
  onEnded: jest.fn(),
  onError: jest.fn(),
  onUnderrun: jest.fn(),
});

const handlerWith = (video: ReturnType<typeof makeVideo>, cb = callbacks()) => {
  const ref = {current: video as never};
  return {handler: new VideoHandler(ref, 'https://h/v.mkv', cb), ref, cb};
};

const cue = (n: number) => ({
  startMs: n * 1000,
  endMs: n * 1000 + 500,
  text: `l${n}`,
});

describe('sous-titres du lecteur', () => {
  it('réutilise la piste au lieu d’en ajouter une à chaque changement', () => {
    const video = makeVideo();
    const {handler} = handlerWith(video);
    expect(handler.showSubtitles([cue(1), cue(2)], 'Français', 'fr')).toBe(
      true,
    );
    expect(handler.showSubtitles([cue(3)], 'Anglais', 'en')).toBe(true);
    expect(
      handler.showSubtitles([cue(4), cue(5), cue(6)], 'Espagnol', 'es'),
    ).toBe(true);
    expect(video.addTextTrack).toHaveBeenCalledTimes(1);
    const track = video.tracks[0] as FakeTrack;
    expect(track.cues).toHaveLength(3);
    expect(track.mode).toBe('showing');
  });

  it('vide les repères précédents avant d’en poser de nouveaux', () => {
    const video = makeVideo();
    const {handler} = handlerWith(video);
    handler.showSubtitles([cue(1), cue(2)], 'Français', 'fr');
    handler.showSubtitles([cue(3)], 'Anglais', 'en');
    const track = video.tracks[0] as FakeTrack;
    expect(track.removeCue).toHaveBeenCalledTimes(2);
    expect(track.cues.map((c) => (c as {text: string}).text)).toEqual(['l3']);
  });

  it('masque en vidant la piste, puis la réutilise', () => {
    const video = makeVideo();
    const {handler} = handlerWith(video);
    handler.showSubtitles([cue(1)], 'Français', 'fr');
    handler.hideSubtitles();
    const track = video.tracks[0] as FakeTrack;
    expect(track.mode).toBe('disabled');
    expect(track.cues).toHaveLength(0);
    handler.showSubtitles([cue(2)], 'Français', 'fr');
    expect(video.addTextTrack).toHaveBeenCalledTimes(1);
    expect(track.mode).toBe('showing');
  });

  it('rend false sans lecteur', () => {
    const {handler, ref} = handlerWith(makeVideo());
    ref.current = null as never;
    expect(handler.showSubtitles([cue(1)], 'Français', 'fr')).toBe(false);
  });
});

describe('libération du lecteur', () => {
  beforeEach(() => {
    globalThis.gmedia = {} as never;
  });

  it('libère en synchrone quand le SDK répond à temps', () => {
    const video = makeVideo();
    const {handler, ref} = handlerWith(video);
    expect(handler.release()).toBe(true);
    expect(video.deinitialize).not.toHaveBeenCalled();
    expect(ref.current).toBeNull();
    expect(globalThis.gmedia).toBeNull();
  });

  it('libère quand même après un délai dépassé : référence rendue, libération asynchrone demandée', () => {
    const video = makeVideo(() => 'timedout');
    const {handler, ref} = handlerWith(video);
    expect(handler.release()).toBe(false);
    expect(video.deinitializeSync).toHaveBeenCalledWith(1500);
    expect(video.deinitialize).toHaveBeenCalledTimes(1);
    expect(ref.current).toBeNull();
    expect(globalThis.gmedia).toBeNull();
  });

  it('libère aussi quand le SDK lève une erreur', () => {
    const video = makeVideo(() => {
      throw new Error('boum');
    });
    video.deinitialize.mockImplementation(() =>
      Promise.reject(new Error('boum')),
    );
    const {handler, ref} = handlerWith(video);
    expect(() => handler.release()).not.toThrow();
    expect(video.deinitialize).toHaveBeenCalledTimes(1);
    expect(ref.current).toBeNull();
    expect(globalThis.gmedia).toBeNull();
  });

  it('une pause qui échoue n’empêche pas la libération', () => {
    const video = makeVideo();
    video.pause.mockImplementation(() => {
      throw new Error('pause');
    });
    const {handler, ref} = handlerWith(video);
    expect(handler.release()).toBe(true);
    expect(ref.current).toBeNull();
  });

  it('libère le lecteur dont l’initialisation finit après la sortie', async () => {
    let finish: () => void = () => undefined;
    const video = {
      ...makeVideo(),
      initialize: jest.fn(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      ),
    };
    const {VideoPlayer} = jest.requireMock(
      '@amazon-devices/react-native-w3cmedia',
    );
    VideoPlayer.mockImplementation(() => video);
    const cb = callbacks();
    const ref = {current: null as never};
    const handler = new VideoHandler(ref, 'https://h/v.mkv', cb);
    await handler.preBufferVideo();
    expect(video.initialize).toHaveBeenCalledTimes(1);
    handler.release();
    expect(video.deinitializeSync).not.toHaveBeenCalled();
    finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(video.deinitializeSync).toHaveBeenCalledTimes(1);
    expect(cb.onMetadata).not.toHaveBeenCalled();
    expect(globalThis.gmedia).toBeNull();
  });
});

describe('coupures de lecture', () => {
  it('signale une coupure sur waiting, pas pendant un saut', () => {
    const video = makeVideo();
    const {handler, cb} = handlerWith(video);
    handler.onWaiting();
    expect(cb.onUnderrun).toHaveBeenCalledTimes(1);
    video.seeking = true;
    handler.onWaiting();
    handler.onSeeking();
    expect(cb.onUnderrun).toHaveBeenCalledTimes(1);
    expect(cb.onBuffering).toHaveBeenCalledWith(true);
  });
});

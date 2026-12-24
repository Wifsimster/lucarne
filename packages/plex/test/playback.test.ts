import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ANDROID_TV_CAPS,
  BASELINE_CAPS,
  MAX_DIRECT_BITRATE_KBPS,
  QUALITY_LADDER,
  createPlexServerApi,
  createTimelineReporter,
  decidePlayback,
  directUrl,
  planPlayback,
  prepareStream,
  probeUrl,
  profileExtra,
  redact,
  resumeStartMs,
  streamDecisionUrl,
  streamPingUrl,
  streamStopUrl,
  streamUrl,
} from '../src/index.ts';
import type {
  PlaybackCaps,
  FetchInit,
  FetchLike,
  PlexDevice,
  PlexItem,
  PlexMedia,
  PlexStreamInfo,
  TimelineReport,
} from '../src/index.ts';

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.1.0',
  platform: 'Vega',
  platformVersion: '1.2',
  device: 'Fire TV',
  deviceName: 'lucarne',
};

const video = (extra: Partial<PlexStreamInfo> = {}): PlexStreamInfo => ({
  id: 1,
  streamType: 1,
  language: null,
  codec: 'h264',
  channels: null,
  displayTitle: null,
  selected: false,
  bitDepth: 8,
  ...extra,
});

const audio = (codec: string): PlexStreamInfo => ({
  id: 2,
  streamType: 2,
  language: 'fra',
  codec,
  channels: 2,
  displayTitle: null,
  selected: true,
});

function media(extra: Partial<PlexMedia> = {}, streams: PlexStreamInfo[] = [video(), audio('aac')]): PlexMedia {
  return {
    id: 1,
    videoResolution: '1080',
    container: 'mp4',
    videoCodec: 'h264',
    audioCodec: 'aac',
    bitrate: 8000,
    videoProfile: 'high',
    parts: [{ id: 1, key: '/library/parts/1/2/file.mp4', duration: 1000, container: 'mp4', streams }],
    ...extra,
  };
}

function item(...medias: PlexMedia[]): PlexItem {
  return {
    ratingKey: '42',
    type: 'movie',
    title: 'Titre',
    year: 2020,
    summary: '',
    duration: 6000000,
    viewOffset: null,
    viewCount: 0,
    thumb: null,
    art: null,
    genre: null,
    contentRating: null,
    index: null,
    parentIndex: null,
    parentRatingKey: null,
    parentTitle: null,
    parentThumb: null,
    grandparentRatingKey: null,
    grandparentTitle: null,
    grandparentThumb: null,
    grandparentArt: null,
    leafCount: null,
    viewedLeafCount: null,
    childCount: null,
    media: medias,
  };
}

const reason = (m: PlexMedia): string => {
  const decision = decidePlayback(item(m));
  return decision.kind === 'refused' ? decision.reason : decision.kind;
};

describe('décision de lecture v1', () => {
  it('lit en direct un MP4 H.264 + AAC en SDR', () => {
    assert.equal(reason(media()), 'direct');
  });

  it('lit en direct MOV et M4V, et l’audio AC3', () => {
    assert.equal(reason(media({ container: 'mov' })), 'direct');
    assert.equal(reason(media({ container: 'm4v' })), 'direct');
    assert.equal(reason(media({ audioCodec: 'ac3' })), 'direct');
  });

  it('refuse MKV, AVI et conteneurs inconnus', () => {
    assert.equal(reason(media({ container: 'mkv' })), 'container');
    assert.equal(reason(media({ container: 'avi' })), 'container');
    const unknown = media({ container: null });
    unknown.parts[0].container = null;
    assert.equal(reason(unknown), 'container');
  });

  it('refuse HEVC, AV1 et VC-1', () => {
    for (const codec of ['hevc', 'av1', 'vc1']) assert.equal(reason(media({ videoCodec: codec })), 'video');
  });

  it('refuse EAC3, DTS, TrueHD, FLAC', () => {
    for (const codec of ['eac3', 'dca', 'truehd', 'flac']) assert.equal(reason(media({ audioCodec: codec })), 'audio');
  });

  it('refuse le HDR : profondeur 10 bits, PQ, HLG, Dolby Vision', () => {
    for (const extra of [{ bitDepth: 10 }, { colorTrc: 'smpte2084' }, { colorTrc: 'arib-std-b67' }, { dovi: true }]) {
      assert.equal(reason(media({}, [video(extra), audio('aac')])), 'hdr');
    }
  });

  it('refuse au-dessus du débit maximal, accepte à la limite', () => {
    assert.equal(reason(media({ bitrate: MAX_DIRECT_BITRATE_KBPS + 1 })), 'bitrate');
    assert.equal(reason(media({ bitrate: MAX_DIRECT_BITRATE_KBPS })), 'direct');
    assert.equal(reason(media({ bitrate: null })), 'direct');
  });

  it('refuse un élément sans fichier ou sans clé de partie', () => {
    const none = decidePlayback(item());
    assert.deepEqual(none, { kind: 'refused', reason: 'no-media', facts: null });
    const keyless = media();
    keyless.parts[0].key = null;
    assert.equal(reason(keyless), 'no-part');
  });

  it('choisit la première version lisible quand il y en a plusieurs', () => {
    const decision = decidePlayback(item(media({ container: 'mkv' }), media({ id: 2 })));
    assert.equal(decision.kind, 'direct');
    if (decision.kind === 'direct') assert.equal(decision.media.id, 2);
  });

  it('rapporte les faits du premier fichier quand tout est refusé', () => {
    const decision = decidePlayback(item(media({ container: 'mkv', videoCodec: 'hevc', audioCodec: 'eac3' })));
    assert.equal(decision.kind, 'refused');
    if (decision.kind === 'refused') {
      assert.equal(decision.reason, 'container');
      assert.deepEqual(decision.facts, {
        container: 'mkv',
        video: 'hevc',
        audio: 'eac3',
        bitrateKbps: 8000,
        resolution: '1080',
      });
    }
  });
});

describe('URL de lecture et journaux', () => {
  it('assemble l’adresse du serveur, la clé de la partie et le jeton', () => {
    const decision = decidePlayback(item(media()));
    assert.equal(decision.kind, 'direct');
    if (decision.kind !== 'direct') return;
    assert.equal(
      directUrl({ uri: 'https://a-b.plex.direct:32400/', token: 'sec ret' }, decision.part),
      'https://a-b.plex.direct:32400/library/parts/1/2/file.mp4?X-Plex-Token=sec%20ret',
    );
  });

  it('masque le jeton dans toute chaîne journalisée', () => {
    const url = 'https://h:32400/library/parts/1/2/file.mp4?X-Plex-Token=abc123&x=1';
    const out = redact(`échec ${url} (token=zzz)`);
    assert.ok(!out.includes('abc123'));
    assert.ok(!out.includes('zzz'));
    assert.ok(out.includes('X-Plex-Token=***'));
  });

  it('masque le jeton au format en-tête', () => {
    const out = redact('requête refusée X-Plex-Token: abc123 pour https://h:32400/x');
    assert.ok(!out.includes('abc123'));
    assert.ok(out.includes('X-Plex-Token: ***'));
    assert.ok(out.includes('https://h:32400/x'));
  });

  it('masque le jeton au format JSON', () => {
    const out = redact('{"error":"refus","token":"abc123","X-Plex-Token": "def456","status":401}');
    assert.ok(!out.includes('abc123'));
    assert.ok(!out.includes('def456'));
    assert.ok(out.includes('"token":"***"'));
    assert.ok(out.includes('"status":401'));
  });
});

describe('sonde HTTP avant lecture', () => {
  const respond =
    (status: number): FetchLike =>
    async () => ({ ok: status >= 200 && status < 300, status, json: async () => ({}) });

  it('accepte 200 et 206 et demande un seul octet', async () => {
    let seen: FetchInit | undefined;
    const fetchImpl: FetchLike = async (_url, init) => {
      seen = init;
      return { ok: true, status: 206, json: async () => ({}) };
    };
    assert.deepEqual(await probeUrl(fetchImpl, 'https://h/x', device, 'cid'), { ok: true, status: 206 });
    assert.equal(seen?.headers?.Range, 'bytes=0-0');
  });

  it('rapporte le statut HTTP d’un refus', async () => {
    assert.deepEqual(await probeUrl(respond(404), 'https://h/x', device, 'cid'), {
      ok: false,
      status: 404,
      message: 'HTTP 404',
    });
  });

  it('rapporte une coupure réseau sans jeton', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error('échec https://h/x?X-Plex-Token=abc123');
    };
    const result = await probeUrl(fetchImpl, 'https://h/x', device, 'cid');
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, null);
      assert.ok(!result.message.includes('abc123'));
    }
  });

  it('abandonne après le délai', async () => {
    const fetchImpl: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abort'))));
    const result = await probeUrl(fetchImpl, 'https://h/x', device, 'cid', 10);
    assert.deepEqual(result, { ok: false, status: null, message: 'délai dépassé' });
  });
});

describe('timeline', () => {
  function reporter(intervalMs = 10000) {
    const sent: TimelineReport[] = [];
    let clock = 0;
    const timeline = createTimelineReporter({
      ratingKey: '42',
      durationMs: 6000000,
      intervalMs,
      now: () => clock,
      send: async (report) => {
        sent.push(report);
      },
    });
    return {
      sent,
      at: (ms: number) => {
        clock = ms;
      },
      timeline,
    };
  }

  it('envoie tout de suite au démarrage puis toutes les 10 s en lecture', () => {
    const { sent, at, timeline } = reporter();
    at(1000);
    timeline.sync('playing', 5000);
    at(5000);
    timeline.sync('playing', 9000);
    at(10999);
    timeline.sync('playing', 15000);
    assert.equal(sent.length, 1);
    at(11000);
    timeline.sync('playing', 16000);
    assert.deepEqual(
      sent.map((r) => [r.state, r.timeMs]),
      [
        ['playing', 5000],
        ['playing', 16000],
      ],
    );
  });

  it('envoie à la pause, une seule fois, puis à la reprise', () => {
    const { sent, at, timeline } = reporter();
    at(1000);
    timeline.sync('playing', 1000);
    at(2000);
    timeline.sync('paused', 2000);
    at(20000);
    timeline.sync('paused', 2000);
    at(21000);
    timeline.sync('playing', 2000);
    assert.deepEqual(
      sent.map((r) => r.state),
      ['playing', 'paused', 'playing'],
    );
  });

  it('envoie l’arrêt avec la position puis se tait', () => {
    const { sent, at, timeline } = reporter();
    at(1000);
    timeline.sync('playing', 1000);
    at(2000);
    timeline.sync('stopped', 123456.7);
    at(60000);
    timeline.sync('playing', 130000);
    timeline.sync('stopped', 130000);
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[1], { ratingKey: '42', state: 'stopped', timeMs: 123457, durationMs: 6000000 });
  });

  it('ne laisse pas un échec d’envoi remonter', () => {
    const timeline = createTimelineReporter({
      ratingKey: '1',
      durationMs: 1,
      send: () => Promise.reject(new Error('réseau')),
    });
    assert.doesNotThrow(() => timeline.sync('playing', 0));
  });

  it('poste /:/timeline avec l’état, la position et la durée, et le jeton en en-tête', async () => {
    const calls: Array<{ url: string; init?: FetchInit }> = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({}) };
    };
    const api = createPlexServerApi({
      fetch: fetchImpl,
      device,
      clientId: 'cid',
      target: { uri: 'https://h:32400/', token: 'tok' },
    });
    await api.timeline({ ratingKey: '42', state: 'paused', timeMs: 1500, durationMs: 6000000 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init?.method, 'POST');
    assert.equal(
      calls[0].url,
      'https://h:32400/:/timeline?ratingKey=42&key=%2Flibrary%2Fmetadata%2F42&state=paused&time=1500&duration=6000000',
    );
    assert.equal(calls[0].init?.headers?.['X-Plex-Token'], 'tok');
    assert.ok(!calls[0].url.includes('tok'));
  });
});

describe('point de reprise', () => {
  it('reprend à la position de Plex', () => {
    assert.equal(resumeStartMs(2472000, 6000000), 2472000);
  });

  it('repart du début sans position, avec une position nulle ou invalide', () => {
    assert.equal(resumeStartMs(0, 6000000), 0);
    assert.equal(resumeStartMs(-5, 6000000), 0);
    assert.equal(resumeStartMs(Number.NaN, 6000000), 0);
  });

  it('repart du début à moins de 5 s de la fin, garde la position juste avant', () => {
    assert.equal(resumeStartMs(5995000, 6000000), 0);
    assert.equal(resumeStartMs(6000000, 6000000), 0);
    assert.equal(resumeStartMs(5994999, 6000000), 5994999);
  });

  it('garde la position quand la durée est inconnue', () => {
    assert.equal(resumeStartMs(1000, null), 1000);
  });
});

const STREAM_CAPS: PlaybackCaps = {
  containers: ['mp4', 'mov', 'm4v', 'mkv'],
  video: ['h264', 'hevc'],
  audio: ['aac', 'ac3', 'eac3'],
  hdr: false,
  serverStream: true,
};

const kinds = (m: PlexMedia[], caps: PlaybackCaps): string[] =>
  planPlayback(item(...m), caps).map((d) => (d.kind === 'refused' ? `refused:${d.reason}` : d.kind));

const mkv = (extra: Partial<PlexMedia> = {}, streams?: PlexStreamInfo[]): PlexMedia =>
  media({ container: 'mkv', ...extra }, streams);

describe('décision de lecture : MKV et serveur', () => {
  it('profil Android TV : MKV en direct, DTS par le serveur, HDR 4K refusé', () => {
    assert.deepEqual(kinds([mkv({ videoCodec: 'hevc', audioCodec: 'eac3' })], ANDROID_TV_CAPS), [
      'direct',
      'directStream',
      'transcode',
    ]);
    assert.deepEqual(kinds([mkv({ audioCodec: 'dca' })], ANDROID_TV_CAPS), ['directStream', 'transcode']);
    const hdr = [video({ colorTrc: 'smpte2084', bitDepth: 10, codec: 'hevc' }), audio('truehd')];
    const uhd = mkv({ videoCodec: 'hevc', audioCodec: 'truehd', videoResolution: '4k', bitrate: 16000 }, hdr);
    assert.deepEqual(kinds([uhd], ANDROID_TV_CAPS), ['refused:hdr']);
  });

  it('garde le profil de départ sans serveur : MKV refusé', () => {
    assert.deepEqual(kinds([mkv()], BASELINE_CAPS), ['refused:container']);
  });

  it('lit un MKV H.264 + AAC en direct quand le lecteur sait le conteneur, puis repli en remux, puis transcodage', () => {
    assert.deepEqual(kinds([mkv()], STREAM_CAPS), ['direct', 'directStream', 'transcode']);
  });

  it('remuxe un MKV dont le conteneur n’est pas lisible, sans toucher à l’image', () => {
    const caps = { ...STREAM_CAPS, containers: ['mp4'] };
    assert.deepEqual(kinds([mkv()], caps), ['directStream', 'transcode']);
  });

  it('convertit l’audio sans transcoder l’image : EAC3 inconnu du lecteur', () => {
    const caps = { ...STREAM_CAPS, audio: ['aac', 'ac3'] };
    assert.deepEqual(kinds([mkv({ audioCodec: 'eac3' })], caps), ['directStream', 'transcode']);
  });

  it('transcode quand la vidéo n’est pas lisible : HEVC sans décodeur, AV1', () => {
    const caps = { ...STREAM_CAPS, video: ['h264'] };
    assert.deepEqual(kinds([mkv({ videoCodec: 'hevc' })], caps), ['transcode']);
    assert.deepEqual(kinds([mkv({ videoCodec: 'av1', audioCodec: 'opus' })], caps), ['transcode']);
  });

  it('transcode le HDR en 1080p, refuse le HDR en 4K', () => {
    const hdr = [video({ colorTrc: 'smpte2084', bitDepth: 10, codec: 'hevc' }), audio('eac3')];
    const hd = mkv({ videoCodec: 'hevc', audioCodec: 'eac3' }, hdr);
    assert.deepEqual(kinds([hd], STREAM_CAPS), ['transcode']);
    const uhd = mkv({ videoCodec: 'hevc', audioCodec: 'truehd', videoResolution: '4k', bitrate: 16000 }, hdr);
    assert.deepEqual(kinds([uhd], STREAM_CAPS), ['refused:hdr']);
  });

  it('refuse le 4K qu’il faudrait transcoder, mais remuxe un 4K H.264 sous le débit maximal', () => {
    const caps = { ...STREAM_CAPS, video: ['h264'], containers: ['mp4'] };
    assert.deepEqual(kinds([mkv({ videoCodec: 'hevc', videoResolution: '4k' })], caps), ['refused:video']);
    assert.deepEqual(kinds([mkv({ videoResolution: '4k' })], caps), ['directStream']);
  });

  it('refuse un débit trop élevé en 4K, remuxe et transcode en 1080p', () => {
    const caps = { ...STREAM_CAPS, containers: ['mp4'] };
    assert.deepEqual(kinds([mkv({ videoResolution: '4k', bitrate: MAX_DIRECT_BITRATE_KBPS + 1 })], caps), [
      'refused:bitrate',
    ]);
    assert.deepEqual(kinds([mkv({ bitrate: MAX_DIRECT_BITRATE_KBPS + 1 })], caps), ['transcode']);
  });

  it('préfère le direct d’une autre version au remux de la première', () => {
    const caps = { ...STREAM_CAPS, containers: ['mp4'] };
    assert.deepEqual(kinds([mkv(), media({ id: 2 })], caps), [
      'direct',
      'directStream',
      'directStream',
      'transcode',
      'transcode',
    ]);
    const decision = decidePlayback(item(mkv(), media({ id: 2 })), caps);
    assert.equal(decision.kind, 'direct');
    if (decision.kind === 'direct') assert.equal(decision.media.id, 2);
  });

  it('un fichier sans clé de partie reste refusé', () => {
    const keyless = mkv();
    keyless.parts[0].key = null;
    assert.deepEqual(kinds([keyless], STREAM_CAPS), ['refused:no-part']);
  });

  it('garde le MP4 H.264 + AAC en lecture directe, avec ou sans serveur', () => {
    assert.equal(decidePlayback(item(media()), STREAM_CAPS).kind, 'direct');
    assert.equal(decidePlayback(item(media())).kind, 'direct');
  });
});

describe('adresses du transcodeur Plex', () => {
  const target = { uri: 'https://h:32400/', token: 'sec ret' };
  const plan = (kind: 'directStream' | 'transcode') => {
    const decision = planPlayback(item(mkv()), STREAM_CAPS).find((d) => d.kind === kind);
    assert.ok(decision && decision.kind !== 'refused');
    return decision;
  };
  const options = (kind: 'directStream' | 'transcode', offsetMs = 0) => ({
    ratingKey: '42',
    plan: plan(kind),
    device,
    clientId: 'cid',
    session: 'sess-1',
    offsetMs,
  });
  const query = (url: string) => new URL(url).searchParams;

  it('demande un MKV en copiant la vidéo, avec le décalage en secondes entières et le jeton dans l’adresse', () => {
    const url = streamUrl(target, options('directStream', 2472999));
    assert.ok(url.startsWith('https://h:32400/video/:/transcode/universal/start.mkv?'));
    const q = query(url);
    assert.equal(q.get('path'), '/library/metadata/42');
    assert.equal(q.get('mediaIndex'), '0');
    assert.equal(q.get('protocol'), 'http');
    assert.equal(q.get('offset'), '2472');
    assert.equal(q.get('directPlay'), '0');
    assert.equal(q.get('directStream'), '1');
    assert.equal(q.get('directStreamAudio'), '1');
    assert.equal(q.get('session'), 'sess-1');
    assert.equal(q.get('X-Plex-Token'), 'sec ret');
    assert.equal(q.get('X-Plex-Client-Profile-Name'), 'Generic');
    assert.equal(q.get('maxVideoBitrate'), null);
    assert.equal(q.get('X-Plex-Session-Identifier'), null);
  });

  it('force le transcodage complet, plafonné en débit et en taille', () => {
    const q = query(streamUrl(target, options('transcode')));
    assert.equal(q.get('directStream'), '0');
    assert.equal(q.get('directStreamAudio'), '0');
    assert.equal(q.get('maxVideoBitrate'), String(QUALITY_LADDER[0]?.maxVideoBitrateKbps));
    assert.equal(q.get('videoResolution'), '1920x1080');
  });

  it('applique le palier de qualité demandé au transcodage, jamais à la copie de la vidéo', () => {
    const step = QUALITY_LADDER[2];
    const q = query(streamUrl(target, { ...options('transcode'), quality: step }));
    assert.equal(q.get('maxVideoBitrate'), '2000');
    assert.equal(q.get('videoResolution'), '1280x720');
    assert.equal(query(streamUrl(target, { ...options('directStream'), quality: step })).get('maxVideoBitrate'), null);
  });

  it('décrit les limites de la clé : niveau H.264 4.1, 6 canaux AAC', () => {
    const extra = profileExtra(plan('transcode'));
    assert.ok(extra.includes('name=video.level&value=41'));
    assert.ok(extra.includes('scopeName=aac&type=upperBound&name=audio.channels&value=6'));
  });

  it('décrit le profil : H.264 8 bits en MKV, audio AAC puis AC3 en remux, AAC seul en transcodage', () => {
    const copy = profileExtra(plan('directStream'));
    assert.ok(copy.includes('container=mkv'));
    assert.ok(copy.includes('videoCodec=h264'));
    assert.ok(copy.includes('audioCodec=aac,ac3'));
    assert.ok(copy.includes('name=video.bitDepth&value=8'));
    assert.ok(profileExtra(plan('transcode')).includes('audioCodec=aac)'));
    assert.ok(profileExtra(plan('directStream'), []).includes('audioCodec=aac)'));
  });

  it('place la décision et l’arrêt sous la même racine, avec la même session', () => {
    const decision = streamDecisionUrl(target, options('directStream'));
    assert.ok(decision.startsWith('https://h:32400/video/:/transcode/universal/decision?'));
    assert.equal(query(decision).get('session'), 'sess-1');
    assert.equal(
      streamStopUrl(target, 'sess-1'),
      'https://h:32400/video/:/transcode/universal/stop?session=sess-1&X-Plex-Token=sec%20ret',
    );
  });

  it('masque le jeton quand l’adresse est journalisée', () => {
    const out = redact(streamUrl(target, options('directStream')));
    assert.ok(!out.includes('sec%20ret'));
    assert.ok(out.includes('X-Plex-Token=***'));
  });

  const answer =
    (body: unknown, status = 200): FetchLike =>
    async () => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    });

  it('accepte une décision « conversion possible » et rend l’adresse de lecture', async () => {
    const result = await prepareStream(
      answer({ MediaContainer: { generalDecisionCode: 1001 } }),
      target,
      options('directStream'),
      1000,
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.code, 1001);
      assert.equal(result.session, 'sess-1');
      assert.ok(result.url.includes('/start.mkv?'));
    }
  });

  it('refuse une décision d’erreur sans jeton dans le message', async () => {
    const result = await prepareStream(
      answer({
        MediaContainer: {
          generalDecisionCode: 2000,
          generalDecisionText: 'Neither direct play nor conversion is available. X-Plex-Token=abc',
        },
      }),
      target,
      options('directStream'),
      1000,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 200);
      assert.ok(result.message.startsWith('décision 2000'));
      assert.ok(!result.message.includes('abc'));
    }
  });

  it('rapporte le statut HTTP, la coupure réseau et le délai', async () => {
    const http = await prepareStream(answer({}, 400), target, options('directStream'), 1000);
    assert.deepEqual(http, { ok: false, status: 400, message: 'HTTP 400' });
    const down = await prepareStream(
      async () => {
        throw new Error('coupé https://h/x?X-Plex-Token=abc');
      },
      target,
      options('directStream'),
      1000,
    );
    assert.equal(down.ok, false);
    if (!down.ok) {
      assert.equal(down.status, null);
      assert.ok(!down.message.includes('abc'));
    }
    const slow = await prepareStream(
      (_url, init) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('abort')))),
      target,
      options('directStream'),
      10,
    );
    assert.deepEqual(slow, { ok: false, status: null, message: 'délai dépassé' });
  });

  it('ne rend aucune erreur quand l’arrêt échoue', async () => {
    const api = createPlexServerApi({
      fetch: async () => {
        throw new Error('réseau');
      },
      device,
      clientId: 'cid',
      target,
    });
    await assert.doesNotReject(api.stopStream('sess-1'));
  });

  it('envoie le ping de session sous la même racine, avec le jeton', () => {
    assert.equal(
      streamPingUrl(target, 'sess-1'),
      'https://h:32400/video/:/transcode/universal/ping?session=sess-1&X-Plex-Token=sec%20ret',
    );
  });

  it('rend vrai quand le ping est accepté, faux sur un refus ou une coupure', async () => {
    const api = (fetch: FetchLike) => createPlexServerApi({ fetch, device, clientId: 'cid', target });
    const seen: string[] = [];
    const ok = api(async (url) => {
      seen.push(String(url));
      return { ok: true, status: 200, json: async () => ({}) } as never;
    });
    assert.equal(await ok.pingStream('sess-1'), true);
    assert.ok(seen[0]?.includes('/video/:/transcode/universal/ping?session=sess-1'));
    const refused = api(async () => ({ ok: false, status: 404, json: async () => ({}) }) as never);
    assert.equal(await refused.pingStream('sess-1'), false);
    const down = api(async () => {
      throw new Error('réseau');
    });
    assert.equal(await down.pingStream('sess-1'), false);
  });
});

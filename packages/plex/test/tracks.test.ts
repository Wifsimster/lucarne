import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPlexServerApi,
  parseCues,
  parseItem,
  parseTracks,
  planPlayback,
  shiftCues,
  playbackTracks,
  selectStreamsQuery,
  streamUrl,
  subtitleDelivery,
  subtitleUrl,
} from '../src/index.ts';
import type { FetchInit, FetchLike, PlaybackCaps, PlexDevice, PlexItem } from '../src/index.ts';

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.1.0',
  platform: 'Vega',
  platformVersion: '1.2',
  device: 'Fire TV',
  deviceName: 'lucarne',
};

const raw = {
  ratingKey: '42',
  type: 'movie',
  title: 'Titre',
  Media: [
    {
      id: 1,
      container: 'mkv',
      videoCodec: 'h264',
      audioCodec: 'dca',
      videoResolution: '1080',
      bitrate: 8000,
      Part: [
        {
          id: 23,
          key: '/library/parts/23/1/file.mkv',
          container: 'mkv',
          Stream: [
            { id: 1, streamType: 1, codec: 'h264', bitDepth: 8 },
            {
              id: 198,
              streamType: 2,
              codec: 'dca',
              channels: 8,
              language: 'English',
              languageCode: 'eng',
              displayTitle: 'English (DCA 7.1)',
              default: true,
              selected: true,
            },
            {
              id: 199,
              streamType: 2,
              codec: 'ac3',
              channels: 2,
              language: 'English',
              languageCode: 'eng',
              displayTitle: 'English (AC3 Stereo)',
              title: 'Commentary',
            },
            {
              id: 200,
              streamType: 2,
              codec: 'aac',
              channels: 2,
              language: 'Français',
              languageCode: 'fra',
              displayTitle: 'Français (AAC Stéréo)',
            },
            {
              id: 201,
              streamType: 3,
              codec: 'pgs',
              language: 'English',
              languageCode: 'eng',
              displayTitle: 'English',
              title: 'SDH',
              hearingImpaired: true,
            },
            {
              id: 202,
              streamType: 3,
              codec: 'srt',
              language: 'Français',
              languageCode: 'fra',
              displayTitle: 'Français',
            },
            {
              id: 83232,
              streamType: 3,
              codec: 'srt',
              format: 'srt',
              key: '/library/streams/83232',
              language: 'Français',
              languageCode: 'fra',
              displayTitle: 'Français',
              forced: 1,
              selected: true,
            },
          ],
        },
      ],
    },
  ],
};

const item = (): PlexItem => parseItem(raw) as PlexItem;

const STREAM_CAPS: PlaybackCaps = {
  containers: ['mp4', 'mkv'],
  video: ['h264'],
  audio: ['aac', 'ac3'],
  hdr: false,
  serverStream: true,
};

const kinds = (caps: PlaybackCaps, tracks = {}): string[] =>
  planPlayback(item(), caps, tracks).map((d) => (d.kind === 'refused' ? `refused:${d.reason}` : d.kind));

describe('pistes d’un fichier', () => {
  it('lit identifiant, langue, canaux, forcée, malentendants, défaut et sélection', () => {
    const tracks = parseTracks(item());
    assert.ok(tracks);
    assert.equal(tracks.partId, 23);
    assert.deepEqual(
      tracks.audio.map((t) => [t.id, t.languageCode, t.channels, t.selected, t.isDefault, t.title]),
      [
        [198, 'eng', 8, true, true, null],
        [199, 'eng', 2, false, false, 'Commentary'],
        [200, 'fra', 2, false, false, null],
      ],
    );
    assert.deepEqual(
      tracks.subtitles.map((t) => [t.id, t.forced, t.hearingImpaired, t.selected, t.key, t.format]),
      [
        [201, false, true, false, null, null],
        [202, false, false, false, null, null],
        [83232, true, false, true, '/library/streams/83232', 'srt'],
      ],
    );
    assert.equal(tracks.audioId, 198);
    assert.equal(tracks.subtitleId, 83232);
  });

  it('prend la piste par défaut ou la première quand rien n’est sélectionné, et aucun sous-titre', () => {
    const bare = item();
    for (const s of bare.media[0]?.parts[0]?.streams ?? []) {
      s.selected = false;
      delete s.default;
    }
    const tracks = parseTracks(bare);
    assert.equal(tracks?.audioId, 198);
    assert.equal(tracks?.subtitleId, null);
  });

  it('rend null sans piste ni fichier', () => {
    const empty = item();
    if (empty.media[0]) empty.media[0].parts[0]!.streams = [];
    assert.equal(parseTracks(empty), null);
    assert.equal(parseTracks({ ...item(), media: [] }), null);
  });

  it('classe le sous-titre : texte externe SRT ou WebVTT, le reste incrusté', () => {
    assert.equal(subtitleDelivery({ codec: 'srt', format: 'srt', key: '/library/streams/1' }), 'text');
    assert.equal(subtitleDelivery({ codec: 'webvtt', format: null as never, key: '/library/streams/1' }), 'text');
    assert.equal(subtitleDelivery({ codec: 'srt', format: undefined, key: undefined }), 'burn');
    assert.equal(subtitleDelivery({ codec: 'pgs', format: undefined, key: undefined }), 'burn');
    assert.equal(subtitleDelivery({ codec: 'dvd_subtitle', format: undefined, key: '/library/streams/2' }), 'burn');
    assert.equal(subtitleDelivery({ codec: 'ass', format: 'ass', key: '/library/streams/3' }), 'burn');
    assert.equal(subtitleDelivery({ codec: null, format: undefined, key: undefined }), 'burn');
    const tracks = parseTracks(item());
    assert.deepEqual(
      tracks?.subtitles.map((t) => t.delivery),
      ['burn', 'burn', 'text'],
    );
  });

  it('construit l’adresse du sous-titre texte sans jeton dans le chemin', () => {
    const track = parseTracks(item())?.subtitles[2];
    assert.ok(track);
    assert.equal(
      subtitleUrl('https://h:32400/', track, 'to k'),
      'https://h:32400/library/streams/83232?encoding=utf-8&X-Plex-Token=to%20k',
    );
    assert.equal(subtitleUrl('https://h', parseTracks(item())?.subtitles[0]!, 't'), null);
  });
});

describe('sous-titre ASS externe', () => {
  const ass = (): PlexItem => {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.Media[0].Part[0].Stream.push({
      id: 300,
      streamType: 3,
      codec: 'ass',
      format: 'ass',
      key: '/library/streams/300',
      language: 'Français',
      languageCode: 'fra',
      displayTitle: 'Français',
    });
    return parseItem(copy) as PlexItem;
  };

  it('reste incrusté : le serveur ne le convertit pas, aucune adresse texte', () => {
    const tracks = parseTracks(ass());
    const track = tracks?.subtitles.find((t) => t.id === 300);
    assert.ok(track && tracks);
    assert.equal(track.delivery, 'burn');
    assert.equal(subtitleUrl('https://h:32400', track, 't'), null);
    assert.deepEqual(playbackTracks(tracks, 198, 300), {
      audioStreamID: 198,
      subtitleStreamID: 300,
      burnSubtitle: true,
    });
  });

  it('un sous-titre texte intégré (sans fichier) est incrusté, sans adresse : /library/streams répond 501', () => {
    const tracks = parseTracks(item());
    const track = tracks?.subtitles[1];
    assert.ok(track && tracks);
    assert.equal(track.key, null);
    assert.equal(track.delivery, 'burn');
    assert.equal(subtitleUrl('https://h:32400', track, 't'), null);
    assert.equal(playbackTracks(tracks, 198, 202).burnSubtitle, true);
  });
});

describe('choix de pistes dans le plan', () => {
  const tracks = parseTracks(item())!;

  it('Aucun sous-titre : subtitleStreamID 0, pas d’incrustation', () => {
    assert.deepEqual(playbackTracks(tracks, 198, null), { audioStreamID: 198, subtitleStreamID: 0 });
  });

  it('sous-titre texte : pas d’incrustation', () => {
    assert.deepEqual(playbackTracks(tracks, 200, 83232), { audioStreamID: 200, subtitleStreamID: 83232 });
  });

  it('sous-titre image ou intégré : incrustation par Plex', () => {
    assert.deepEqual(playbackTracks(tracks, 198, 201), {
      audioStreamID: 198,
      subtitleStreamID: 201,
      burnSubtitle: true,
    });
    assert.equal(playbackTracks(tracks, 198, 202).burnSubtitle, true);
  });

  it('incrustation : seul le transcodage convient, directs écartés', () => {
    const caps = { ...STREAM_CAPS, audio: ['aac', 'ac3', 'dca'] };
    assert.deepEqual(kinds(caps), ['direct', 'directStream', 'transcode']);
    assert.deepEqual(kinds(caps, { burnSubtitle: true }), ['transcode']);
  });

  it('incrustation sans serveur de flux : refus pour les sous-titres', () => {
    assert.deepEqual(kinds({ ...STREAM_CAPS, serverStream: false, audio: ['dca'] }, { burnSubtitle: true }), [
      'refused:subtitles',
    ]);
  });

  it('piste audio que la clé ne décode pas : plus de lecture directe', () => {
    assert.deepEqual(kinds(STREAM_CAPS), ['directStream', 'transcode']);
    assert.deepEqual(kinds(STREAM_CAPS, { audioStreamID: 200 }), ['direct', 'directStream', 'transcode']);
    const plans = planPlayback(item(), STREAM_CAPS, { audioStreamID: 200 });
    assert.equal(plans[0]?.kind === 'refused' ? '' : plans[0]?.facts.audio, 'aac');
  });

  it('audio sans effet dans le lecteur : repli serveur', () => {
    assert.deepEqual(kinds(STREAM_CAPS, { audioStreamID: 200, serverAudio: true }), ['directStream', 'transcode']);
  });

  it('serverAudio sans serveur de flux garde la lecture directe', () => {
    const caps = { ...STREAM_CAPS, serverStream: false };
    assert.deepEqual(kinds(caps, { audioStreamID: 200, serverAudio: true }), ['direct']);
  });
});

describe('flux avec pistes', () => {
  const plan = (kind: 'directStream' | 'transcode') => {
    const found = planPlayback(item(), STREAM_CAPS, { audioStreamID: 200 }).find((d) => d.kind === kind);
    assert.ok(found && found.kind !== 'refused');
    return found;
  };
  const base = { ratingKey: '42', device, clientId: 'cid', session: 's', offsetMs: 0 };
  const target = { uri: 'https://h:32400', token: 'tok' };

  it('transmet audioStreamID et subtitleStreamID, et subtitles=burn pour l’incrustation', () => {
    const url = new URL(
      streamUrl(target, {
        ...base,
        plan: plan('transcode'),
        tracks: { audioStreamID: 200, subtitleStreamID: 201, burnSubtitle: true },
      }),
    );
    assert.equal(url.searchParams.get('audioStreamID'), '200');
    assert.equal(url.searchParams.get('subtitleStreamID'), '201');
    assert.equal(url.searchParams.get('subtitles'), 'burn');
  });

  it('Aucun sous-titre : subtitleStreamID=0 sans incrustation', () => {
    const url = new URL(
      streamUrl(target, { ...base, plan: plan('directStream'), tracks: { audioStreamID: 200, subtitleStreamID: 0 } }),
    );
    assert.equal(url.searchParams.get('subtitleStreamID'), '0');
    assert.equal(url.searchParams.get('subtitles'), null);
  });

  it('sans pistes, l’adresse reste celle d’avant', () => {
    const url = new URL(streamUrl(target, { ...base, plan: plan('directStream') }));
    for (const name of ['audioStreamID', 'subtitleStreamID', 'subtitles'])
      assert.equal(url.searchParams.get(name), null);
  });
});

describe('selectStreams', () => {
  const calls: { url: string; init?: FetchInit }[] = [];
  const respond =
    (status: number): FetchLike =>
    async (url, init) => {
      calls.push({ url, init });
      return { ok: status < 400, status, json: async () => ({}) };
    };
  const api = (status = 200) =>
    createPlexServerApi({
      fetch: respond(status),
      device,
      clientId: 'cid',
      target: { uri: 'https://h:32400/', token: 'tok' },
    });

  it('construit la requête', () => {
    assert.equal(selectStreamsQuery({ partId: 23, audioStreamID: 200 }), 'audioStreamID=200&allParts=1');
    assert.equal(
      selectStreamsQuery({ partId: 23, audioStreamID: 200, subtitleStreamID: 0 }),
      'audioStreamID=200&subtitleStreamID=0&allParts=1',
    );
    assert.equal(selectStreamsQuery({ partId: 23, subtitleStreamID: 201 }), 'subtitleStreamID=201&allParts=1');
  });

  it('envoie un PUT sur la partie avec le jeton en en-tête seulement', async () => {
    calls.length = 0;
    await api().selectStreams({ partId: 23, audioStreamID: 200, subtitleStreamID: 0 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.init?.method, 'PUT');
    assert.equal(calls[0]?.url, 'https://h:32400/library/parts/23?audioStreamID=200&subtitleStreamID=0&allParts=1');
    assert.equal(calls[0]?.init?.headers?.['X-Plex-Token'], 'tok');
    assert.ok(!calls[0]?.url.includes('tok'));
  });

  it('lève une erreur HTTP quand le serveur refuse', async () => {
    await assert.rejects(() => api(401).selectStreams({ partId: 23, audioStreamID: 200 }), { status: 401 });
  });
});

describe('sous-titres texte', () => {
  it('lit un SRT avec BOM, virgule, balises et plusieurs lignes', () => {
    const srt =
      '﻿1\r\n00:03:51,480 --> 00:03:52,766\r\n<i>Où vas-tu ?</i>\r\nJe pars.\r\n\r\n2\r\n00:03:55,200 --> 00:03:56,000\r\n{\\an8}Salut &amp; merci\r\n';
    assert.deepEqual(parseCues(srt), [
      { startMs: 231480, endMs: 232766, text: 'Où vas-tu ?\nJe pars.' },
      { startMs: 235200, endMs: 236000, text: 'Salut & merci' },
    ]);
  });

  it('lit un WebVTT avec en-tête, notes, identifiants et durées sans heures', () => {
    const vtt =
      'WEBVTT\n\nNOTE un commentaire\n\nintro\n01:02.500 --> 01:04.000 align:start\nBonjour\n\n1:00:00.000 --> 1:00:01.5\nFin\n';
    assert.deepEqual(parseCues(vtt), [
      { startMs: 62500, endMs: 64000, text: 'Bonjour' },
      { startMs: 3600000, endMs: 3601500, text: 'Fin' },
    ]);
  });

  it('ignore les repères vides, inversés ou invalides et trie par début', () => {
    const srt =
      '2\n00:00:05,000 --> 00:00:06,000\nB\n\n1\n00:00:01,000 --> 00:00:02,000\nA\n\n3\n00:00:09,000 --> 00:00:08,000\nX\n\n4\n00:00:10,000 --> 00:00:11,000\n\n';
    assert.deepEqual(
      parseCues(srt).map((c) => c.text),
      ['A', 'B'],
    );
    assert.deepEqual(parseCues(''), []);
    assert.deepEqual(parseCues('pas un sous-titre'), []);
  });
});

describe('décalage des sous-titres', () => {
  const cues = [
    { startMs: 1000, endMs: 3000, text: 'A' },
    { startMs: 5000, endMs: 7000, text: 'B' },
  ];

  it('ne change rien à la lecture directe', () => {
    assert.deepEqual(shiftCues(cues, 0), cues);
  });

  it('recale sur le début du flux relancé et retire ce qui est déjà passé', () => {
    assert.deepEqual(shiftCues(cues, 2000), [
      { startMs: 0, endMs: 1000, text: 'A' },
      { startMs: 3000, endMs: 5000, text: 'B' },
    ]);
    assert.deepEqual(shiftCues(cues, 4000), [{ startMs: 1000, endMs: 3000, text: 'B' }]);
  });
});

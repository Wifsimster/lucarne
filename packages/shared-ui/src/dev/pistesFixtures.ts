import { parseItem, parseTracks, type PlexItem, type PlexTracks } from '@lucarne/plex';

const stream = (id: number, streamType: number, extra: Record<string, unknown>) => ({ id, streamType, ...extra });

const opus = (id: number, channels: number, displayTitle: string, title: string | null, selected = false) =>
  stream(id, 2, {
    codec: 'opus',
    channels,
    language: 'English',
    languageCode: 'eng',
    displayTitle,
    ...(title ? { title } : {}),
    selected,
  });

const sub = (id: number, language: string, code: string, extra: Record<string, unknown> = {}) =>
  stream(id, 3, { codec: 'srt', format: 'srt', language, languageCode: code, displayTitle: language, ...extra });

const PIPELINE: ReadonlyArray<readonly [string, string]> = [
  ['French', 'fra'],
  ['German', 'deu'],
  ['Spanish', 'spa'],
  ['Italian', 'ita'],
  ['Japanese', 'jpn'],
  ['Portuguese', 'por'],
];

function filmOf(streams: Record<string, unknown>[]): PlexTracks {
  const raw = {
    ratingKey: '42',
    type: 'movie',
    title: 'Titre',
    Media: [{ id: 1, container: 'mkv', videoCodec: 'h264', Part: [{ id: 23, key: '/p/23', Stream: streams }] }],
  };
  return parseTracks(parseItem(raw) as PlexItem) as PlexTracks;
}

export function filmReel(): PlexTracks {
  return filmOf([
    stream(1, 1, { codec: 'h264' }),
    opus(10, 6, 'English (UK) (OPUS 5.1)', '[5.1 OPUS]', true),
    opus(11, 2, 'English (UK) (OPUS Stereo)', 'Commentary with Roger Moore [2.0 OPUS]'),
    opus(12, 2, 'English (UK) (OPUS Stereo)', 'Commentary with Guy Hamilton and Michael G. Wilson [2.0 OPUS]'),
    sub(20, 'English', 'eng', { displayTitle: 'English (SRT)', selected: false }),
    sub(21, 'English', 'eng', { displayTitle: 'English SDH (SRT)', title: 'SDH', hearingImpaired: true }),
    sub(22, 'French', 'fra', { displayTitle: 'French (SRT)' }),
    sub(23, 'French', 'fra', { displayTitle: 'French (Forced) (PGS)', codec: 'pgs', format: 'pgs', forced: true }),
    ...PIPELINE.map(([language, code], index) =>
      sub(24 + index, language, code, { displayTitle: `${language} (SRT)` }),
    ),
  ]);
}

export function filmReelWorst(): PlexTracks {
  const longName = 'Commentary with Sir Roger George Moore, Guy Hamilton, Michael G. Wilson and Barbara Broccoli';
  return filmOf([
    stream(1, 1, { codec: 'h264' }),
    opus(10, 6, 'English (UK) (OPUS 5.1)', '[5.1 OPUS]', true),
    opus(11, 2, 'English (UK) (OPUS Stereo)', `${longName} [2.0 OPUS]`),
    stream(12, 2, { codec: 'truehd', channels: 8, language: null, displayTitle: 'Unknown (TRUEHD 7.1)' }),
    stream(13, 2, {
      codec: 'ac3',
      channels: 6,
      language: 'Français',
      languageCode: 'fra',
      displayTitle: 'Français (AC3 5.1)',
      title: 'FR VFi : AC3 5.1',
    }),
    sub(20, 'English', 'eng', { displayTitle: 'English SDH (SRT)', title: 'SDH', hearingImpaired: true }),
    sub(21, 'Chinese', 'zho', { displayTitle: 'Chinese (Simplified) (SRT)' }),
    stream(22, 3, { codec: 'hdmv_pgs_subtitle', language: null, displayTitle: 'Unknown (PGS)' }),
    sub(23, 'French', 'fra', { displayTitle: 'French (Forced) (SRT)', forced: true }),
    ...PIPELINE.map(([language, code], index) =>
      sub(24 + index, language, code, { displayTitle: `${language} (SRT)` }),
    ),
    sub(30, 'Klingon', 'tlh', { displayTitle: 'Klingon (SRT)', title: longName }),
  ]);
}

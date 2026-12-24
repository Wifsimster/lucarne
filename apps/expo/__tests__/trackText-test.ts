import type { PlexTrack } from '@lucarne/plex';
import { trackText } from '@lucarne/shared-ui/src/format';

const audio = (extra: Partial<PlexTrack>): PlexTrack => ({
  id: 1,
  kind: 'audio',
  language: 'English',
  languageCode: 'eng',
  title: null,
  displayTitle: null,
  codec: 'opus',
  channels: 6,
  forced: false,
  hearingImpaired: false,
  isDefault: false,
  selected: false,
  key: null,
  format: null,
  delivery: null,
  ...extra,
});

const subtitle = (extra: Partial<PlexTrack>): PlexTrack =>
  audio({ kind: 'subtitle', codec: 'srt', channels: null, delivery: 'burn', ...extra });

describe('libellés d’audio', () => {
  it.each([
    [
      { displayTitle: 'English (UK) (OPUS 5.1)', title: '[5.1 OPUS]' },
      { title: 'Anglais', detail: 'Royaume-Uni · Opus 5.1' },
    ],
    [
      {
        displayTitle: 'English (UK) (OPUS Stereo)',
        title: 'Commentary with Roger Moore [2.0 OPUS]',
        channels: 2,
      },
      { title: 'Anglais · Commentaire', detail: 'Royaume-Uni · Opus stéréo · Roger Moore' },
    ],
    [
      { displayTitle: 'English (US) (OPUS Stereo)', title: 'Audio Commentary', channels: 2 },
      { title: 'Anglais · Commentaire', detail: 'États-Unis · Opus stéréo' },
    ],
    [
      {
        displayTitle: 'Français (AC3 5.1)',
        language: 'Français',
        languageCode: 'fra',
        codec: 'ac3',
        title: 'FR VFi : AC3 5.1',
      },
      { title: 'Français', detail: 'Dolby Digital 5.1 · VFi' },
    ],
    [
      { displayTitle: 'Français (DTS-HD MA 7.1)', language: 'French', languageCode: 'fre', codec: 'dca', channels: 8 },
      { title: 'Français', detail: 'DTS 7.1' },
    ],
    [
      { displayTitle: 'Deutsch (E-AC3 Mono)', language: 'German', languageCode: 'deu', codec: 'eac3', channels: 1 },
      { title: 'Allemand', detail: 'Dolby Digital Plus mono' },
    ],
    [
      {
        displayTitle: 'Japanese (AAC Stereo)',
        language: 'Japanese',
        languageCode: 'jpn',
        codec: 'aac',
        channels: 2,
        title: 'Director’s Commentary by Nolan',
      },
      { title: 'Japonais · Commentaire', detail: 'AAC stéréo · Nolan' },
    ],
    [
      { displayTitle: 'Unknown (AC3 5.1)', language: null, languageCode: null, codec: 'ac3', title: null },
      { title: 'Langue inconnue', detail: 'Dolby Digital 5.1' },
    ],
    [
      { displayTitle: null, language: 'Anglais', languageCode: null, codec: null, channels: null },
      { title: 'Anglais', detail: null },
    ],
    [
      { displayTitle: 'Spanish (Latin America) (AC3 5.1)', language: 'Spanish', languageCode: 'spa', codec: 'ac3' },
      { title: 'Espagnol', detail: 'Amérique latine · Dolby Digital 5.1' },
    ],
    [
      { displayTitle: 'Klingon (AC3 Surround)', language: 'Klingon', languageCode: 'tlh', codec: 'ac3', channels: 5 },
      { title: 'Klingon', detail: 'Dolby Digital 5 canaux' },
    ],
  ] as Array<[Partial<PlexTrack>, { title: string; detail: string | null }]>)('%j', (input, expected) => {
    expect(trackText(audio(input))).toEqual(expected);
  });

  it('ne laisse aucun crochet, ni doublon de codec, ni mot anglais dans le résultat', () => {
    const text = trackText(
      audio({ displayTitle: 'English (UK) (OPUS 5.1)', title: 'Commentary with Roger Moore [2.0 OPUS]' }),
    );
    expect(`${text.title} ${text.detail}`).not.toMatch(/\[|\]|commentary|with|english/i);
  });
});

describe('libellés de sous-titres', () => {
  it.each([
    [
      { displayTitle: 'English (SRT)', title: 'SDH', hearingImpaired: true },
      { title: 'Anglais · SDH', detail: 'SRT' },
    ],
    [
      { displayTitle: 'French (Forced) (PGS)', language: 'French', languageCode: 'fra', codec: 'pgs', forced: true },
      { title: 'Français · Forcés', detail: 'PGS' },
    ],
    [
      { displayTitle: 'French (SRT)', language: 'French', languageCode: 'fra', title: 'Forced', forced: false },
      { title: 'Français · Forcés', detail: 'SRT' },
    ],
    [
      { displayTitle: 'English', title: 'English SDH', hearingImpaired: true },
      { title: 'Anglais · SDH', detail: 'SRT' },
    ],
    [
      { displayTitle: 'Français', language: 'Français', languageCode: 'fra', title: 'FR Full : SRT' },
      { title: 'Français', detail: 'SRT · Full' },
    ],
    [
      { displayTitle: 'Portuguese (Brazil) (ASS)', language: 'Portuguese', languageCode: 'por', codec: 'ass' },
      { title: 'Portugais', detail: 'Brésil · ASS' },
    ],
    [
      { displayTitle: 'Dutch (VobSub)', language: 'Dutch', languageCode: 'nld', codec: 'dvd_subtitle' },
      { title: 'Néerlandais', detail: 'VobSub' },
    ],
    [
      { displayTitle: 'Unknown', language: null, languageCode: null, codec: 'hdmv_pgs_subtitle' },
      { title: 'Langue inconnue', detail: 'PGS' },
    ],
    [
      { displayTitle: 'Chinese (Simplified) (SRT)', language: 'Chinese', languageCode: 'zho' },
      { title: 'Chinois', detail: 'simplifié · SRT' },
    ],
    [
      {
        displayTitle: 'English (Forced Narrative)',
        language: 'English',
        languageCode: null,
        title: 'Forced Narrative',
      },
      { title: 'Anglais · Forcés', detail: 'SRT' },
    ],
    [
      { displayTitle: 'English [CC]', language: 'English', languageCode: 'eng', title: null },
      { title: 'Anglais · SDH', detail: 'SRT' },
    ],
    [
      { displayTitle: 'English (SRT)', delivery: 'text', key: '/library/streams/9', format: 'srt' },
      { title: 'Anglais', detail: 'SRT' },
    ],
  ] as Array<[Partial<PlexTrack>, { title: string; detail: string | null }]>)('%j', (input, expected) => {
    expect(trackText(subtitle(input))).toEqual(expected);
  });

  it('ne parle jamais d’incrustation dans la ligne', () => {
    const text = trackText(subtitle({ displayTitle: 'English (SRT)', delivery: 'burn' }));
    expect(`${text.title} ${text.detail}`).not.toMatch(/incrust/i);
  });
});

describe('séparation du commentaire et de la piste principale', () => {
  it('une piste française et son commentaire se distinguent dans la ligne', () => {
    const main = trackText(
      audio({ displayTitle: 'Français (AC3 5.1)', language: 'Français', languageCode: 'fra', codec: 'ac3' }),
    );
    const commentary = trackText(
      audio({
        displayTitle: 'Français (AC3 5.1)',
        language: 'Français',
        languageCode: 'fra',
        codec: 'ac3',
        title: 'Commentaire audio du réalisateur',
      }),
    );
    expect(main.title).toBe('Français');
    expect(commentary.title).toContain('Commentaire');
    expect(commentary.title).not.toBe(main.title);
  });
});

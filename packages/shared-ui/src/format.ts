import { localDay, type EpisodeRelease } from '@lucarne/plex';
import {
  indexLetter,
  NON_LETTER,
  streamsOf,
  type PlexItem,
  type PlexLibraryKind,
  type PlexStreamInfo,
  type PlexTrack,
} from '@lucarne/plex';
import { copy } from './copy';
import type { LibraryFilters } from './plex/libraryFilters';
import type { LanguageBadge } from './plex/languageBadges';
import { watchedState } from './plex/watched';
import { ENGLISH_LANGUAGE_CODES, LANGUAGE_NAMES, REGION_NAMES } from './trackLanguages';

export type CardVariant = 'resume' | 'landscape' | 'poster';

const MS_PER_MINUTE = 60000;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const MAX_LISTED_TRACKS = 4;

const pad = (value: number): string => String(value).padStart(2, '0');

export function formatDuration(ms: number): string {
  const total = Math.max(1, Math.round(ms / MS_PER_MINUTE));
  const hours = Math.floor(total / MINUTES_PER_HOUR);
  const minutes = total % MINUTES_PER_HOUR;
  return hours > 0 ? copy.time.hours(hours, pad(minutes)) : copy.time.minutes(minutes);
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const hours = Math.floor(total / (SECONDS_PER_MINUTE * MINUTES_PER_HOUR));
  const minutes = Math.floor(total / SECONDS_PER_MINUTE) % MINUTES_PER_HOUR;
  const seconds = total % SECONDS_PER_MINUTE;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatTimeOfDay(date: Date): string {
  return copy.time.hours(date.getHours(), pad(date.getMinutes()));
}

export function progressRatio(item: PlexItem): number | null {
  if (!item.viewOffset || !item.duration || item.duration <= 0) return null;
  return Math.min(1, Math.max(0, item.viewOffset / item.duration));
}

export function remainingLabel(item: PlexItem): string | null {
  if (!item.viewOffset || !item.duration) return null;
  const left = item.duration - item.viewOffset;
  return left > 0 ? copy.time.remaining(formatDuration(left)) : null;
}

export function episodeLabel(item: PlexItem): string | null {
  if (item.index === null) return null;
  return item.parentIndex === null ? `É${item.index}` : `S${item.parentIndex} · É${item.index}`;
}

export function backdropPath(item: PlexItem): string | null {
  if (item.type !== 'episode') return item.art;
  return item.art ?? item.grandparentArt ?? item.thumb;
}

export function qualityLabel(videoResolution: string | null | undefined): string | null {
  if (!videoResolution) return null;
  const value = videoResolution.toLowerCase();
  if (value === '4k') return '4K';
  if (value === 'sd') return 'SD';
  return /^\d+$/.test(value) ? `${value}p` : null;
}

export interface CardCaption {
  title: string;
  detail: string;
}

export function cardCaption(item: PlexItem, variant: CardVariant): CardCaption {
  const remaining = remainingLabel(item);
  const year = item.year === null ? '' : String(item.year);
  if (item.type === 'episode') {
    const tail = variant === 'resume' ? remaining : item.title;
    return {
      title: item.grandparentTitle ?? item.title,
      detail: [episodeLabel(item), tail].filter(Boolean).join(' · '),
    };
  }
  return { title: item.title, detail: variant === 'poster' ? year : (remaining ?? year) };
}

export function episodeCaption(item: PlexItem): CardCaption {
  const detail = [item.duration ? formatDuration(item.duration) : null, remainingLabel(item)]
    .filter(Boolean)
    .join(' · ');
  return { title: item.index === null ? item.title : `${item.index} · ${item.title}`, detail };
}

export function resumeIndex(episodes: readonly PlexItem[]): number {
  const started = episodes.findIndex((episode) => (episode.viewOffset ?? 0) > 0);
  if (started >= 0) return started;
  const unseen = episodes.findIndex((episode) => episode.viewCount === 0);
  return unseen >= 0 ? unseen : 0;
}

export function languagePhrase(badges: readonly LanguageBadge[]): string {
  return badges.map((badge) => copy.language[badge]).join(', ');
}

export function watchedPhrase(item: PlexItem): string | null {
  const { watched, left } = watchedState(item);
  if (watched) return item.type === 'show' || item.type === 'season' ? copy.cards.watchedShow : copy.cards.watched;
  return left > 0 ? copy.cards.left(formatCount(left), left >= 2) : null;
}

export function cardAccessibleName(
  caption: CardCaption,
  badges: readonly LanguageBadge[],
  watched: string | null = null,
): string {
  return [caption.title, caption.detail, languagePhrase(badges), watched].filter(Boolean).join(', ');
}

function trackName(stream: PlexStreamInfo): string {
  const forced = stream.forced === true || stream.forced === 1 || stream.forced === '1';
  return trackHeading({
    language: stream.language,
    languageCode: stream.languageCode ?? null,
    title: stream.title ?? null,
    displayTitle: stream.displayTitle,
    codec: stream.codec,
    format: stream.format ?? null,
    channels: stream.channels,
    forced,
    hearingImpaired: stream.hearingImpaired === true,
  });
}

function listTracks(streams: readonly PlexStreamInfo[]): string {
  const names = [...new Set(streams.map(trackName).filter((name) => name !== ''))];
  if (names.length === 0) return copy.detail.none;
  const shown = names.slice(0, MAX_LISTED_TRACKS).join(', ');
  return names.length > MAX_LISTED_TRACKS ? `${shown} ${copy.detail.more(names.length - MAX_LISTED_TRACKS)}` : shown;
}

const AUDIO = 2;
const SUBTITLE = 3;

export function trackSummary(item: PlexItem): { audio: string; subtitles: string } {
  const streams = streamsOf(item);
  return {
    audio: listTracks(streams.filter((s) => s.streamType === AUDIO)),
    subtitles: listTracks(streams.filter((s) => s.streamType === SUBTITLE)),
  };
}

export function hasTracks(item: PlexItem): boolean {
  return streamsOf(item).some((s) => s.streamType === AUDIO || s.streamType === SUBTITLE);
}

const RATING_PREFIX = /^[a-z]{2}\//i;

export function ratingLabel(contentRating: string | null): string | null {
  const label = contentRating?.replace(RATING_PREFIX, '').trim();
  return label ? label : null;
}

export function fileSummary(item: PlexItem): string | null {
  const media = item.media[0];
  if (!media) return null;
  const parts = [
    qualityLabel(media.videoResolution),
    media.videoCodec && codecName(media.videoCodec),
    (media.container ?? media.parts[0]?.container)?.toUpperCase(),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const THOUSANDS_SEPARATOR = '\u202f';
const DIGITS_PER_GROUP = 3;

export function formatCount(value: number): string {
  const digits = String(Math.max(0, Math.trunc(value)));
  const head = digits.length % DIGITS_PER_GROUP || DIGITS_PER_GROUP;
  const groups = [digits.slice(0, head)];
  for (let at = head; at < digits.length; at += DIGITS_PER_GROUP) groups.push(digits.slice(at, at + DIGITS_PER_GROUP));
  return groups.join(THOUSANDS_SEPARATOR);
}

type CountFilters = Partial<LibraryFilters>;

function filterWords(kind: PlexLibraryKind, filters: CountFilters, plural: boolean): string[] {
  const words: string[] = [];
  if (filters.watched && filters.watched !== 'all')
    words.push(copy.library.watched.word[filters.watched][kind](plural));
  if (filters.vf && kind === 'movie') words.push(copy.library.vf.suffix);
  return words;
}

const withGenre = (label: string, filters: CountFilters): string =>
  filters.genre ? `${label} · ${filters.genre.name}` : label;

export function libraryCountLabel(
  kind: PlexLibraryKind,
  total: number | null | undefined,
  filters: CountFilters = {},
): string | null {
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) return null;
  const plural = total >= 2;
  const count = [copy.library.count[kind](formatCount(total), plural), ...filterWords(kind, filters, plural)].join(' ');
  return withGenre(count, filters);
}

export function emptyFilteredLabel(kind: PlexLibraryKind, filters: CountFilters): string {
  return withGenre([copy.library.none[kind], ...filterWords(kind, filters, false)].join(' '), filters);
}

export const NON_LETTER_HINT = NON_LETTER;

function sortSource(item: Pick<PlexItem, 'title' | 'titleSort'>): string {
  const sort = (item.titleSort ?? '').trim();
  return sort !== '' ? sort : (item.title ?? '').trim();
}

export function sortLetter(item: Pick<PlexItem, 'title' | 'titleSort'>): string | null {
  return indexLetter(sortSource(item));
}

const TITLE_SEPARATORS = /[\s:·|,()/\-–]+/;
const UNKNOWN_PLEX = /^unknown\b/i;

function releaseTitle(track: TrackFacts, base: string): string | null {
  if (!track.title) return null;
  const redundant = redundantWords(track, null, base);
  const kept = track.title.split(TITLE_SEPARATORS).filter((word) => word !== '' && !redundant.has(word.toLowerCase()));
  return kept.length > 0 ? kept.join(' ') : null;
}

function baseLabel(track: PlexTrack): string {
  const named = track.displayTitle ?? track.language;
  if (!named) return copy.tracks.unknown;
  if (!track.language && !track.languageCode && UNKNOWN_PLEX.test(named)) {
    return named.replace(UNKNOWN_PLEX, copy.tracks.unknown);
  }
  return named;
}

export function trackLabel(track: PlexTrack): string {
  const base = baseLabel(track);
  const extras = [
    releaseTitle(track, base),
    track.forced ? copy.tracks.forced : null,
    track.hearingImpaired ? copy.tracks.hearingImpaired : null,
    track.delivery === 'burn' ? copy.tracks.burned : null,
  ].filter(Boolean);
  return extras.length > 0 ? `${base} · ${extras.join(' · ')}` : base;
}

export interface TrackText {
  title: string;
  detail: string | null;
}

type TrackFacts = Pick<
  PlexTrack,
  | 'language'
  | 'languageCode'
  | 'title'
  | 'displayTitle'
  | 'codec'
  | 'format'
  | 'channels'
  | 'forced'
  | 'hearingImpaired'
>;

const COMMENTARY = /\bcomment(?:ary|aries|aires?)\b/i;
const COMMENTARY_BY = /\b(?:with|by|avec|par|de)\s+(.+)$/i;
const COMMENTARY_FILLER = /\b(?:audio|director'?s?|the|du|des|commentary|commentaries|commentaires?)\b/gi;
const FORCED_WORD = /\bfor[cç][eé]?s?\b|\bforced(?:\s+narrative)?\b/i;
const SDH_WORD = /\bsdh\b|\bhearing impaired\b|\bmalentendants?\b/i;
const CAPTIONS_TAG = /\[cc\]/i;
const DESCRIPTIVE_WORD = /\bdescriptive(?:\s+audio)?\b|\baudio[\s-]?description\b|\baudiodescription\b/i;
const PARENTHESIS = /\(([^)]*)\)/g;
const CHANNEL_TOKENS = /\b\d\.\d\b|\b(?:mono|stereo|stéréo|surround)\b/gi;
const BRACKETS = /\[[^\]]*\]/g;
const NOTE_SEPARATORS = /[\s:·|,()/\-–[\]]+/;
const UNKNOWN_LANGUAGE = /^(?:unknown|und|undefined|inconnu)\b/i;
const CHANNEL_LAYOUTS: Readonly<Record<number, string>> = { 3: '2.1', 6: '5.1', 7: '6.1', 8: '7.1' };

const CODEC_NAMES: Readonly<Record<string, string>> = {
  opus: 'Opus',
  ac3: 'Dolby Digital',
  eac3: 'Dolby Digital Plus',
  truehd: 'Dolby TrueHD',
  dca: 'DTS',
  dts: 'DTS',
  dtshd: 'DTS-HD',
  'dts-hd': 'DTS-HD',
  dtsma: 'DTS-HD MA',
  aac: 'AAC',
  flac: 'FLAC',
  mp3: 'MP3',
  mp2: 'MP2',
  vorbis: 'Vorbis',
  pcm: 'PCM',
  alac: 'ALAC',
  srt: 'SRT',
  subrip: 'SRT',
  ass: 'ASS',
  ssa: 'SSA',
  webvtt: 'VTT',
  vtt: 'VTT',
  pgs: 'PGS',
  hdmv_pgs_subtitle: 'PGS',
  dvd_subtitle: 'VobSub',
  vobsub: 'VobSub',
  dvb_subtitle: 'DVB',
  mov_text: 'Texte',
  eia_608: 'CC',
  h264: 'H.264',
  hevc: 'HEVC',
  mpeg4: 'MPEG-4',
  mpeg2video: 'MPEG-2',
  vc1: 'VC-1',
};

export const codecName = (codec: string): string => CODEC_NAMES[codec.toLowerCase()] ?? codec.toUpperCase();

function frenchName(name: string): string {
  const key = name.toLowerCase();
  const code = ENGLISH_LANGUAGE_CODES[key];
  return LANGUAGE_NAMES[key] ?? (code ? LANGUAGE_NAMES[code] : undefined) ?? name;
}

function languageName(track: TrackFacts): string | null {
  const code = (track.languageCode ?? '').toLowerCase();
  const byCode = LANGUAGE_NAMES[code] ?? LANGUAGE_NAMES[code.slice(0, 2)];
  if (byCode) return byCode;
  const named = (track.language ?? '').trim();
  if (named !== '' && !UNKNOWN_LANGUAGE.test(named)) return frenchName(named);
  const heading = (track.displayTitle ?? '')
    .replace(BRACKETS, '')
    .replace(PARENTHESIS, '')
    .replace(CHANNEL_TOKENS, '')
    .trim();
  if (heading !== '' && !UNKNOWN_LANGUAGE.test(heading)) return frenchName(heading);
  return null;
}

function regionOf(track: TrackFacts): string | null {
  const heading = (track.displayTitle ?? '').replace(BRACKETS, '');
  for (const match of heading.matchAll(PARENTHESIS)) {
    const region = REGION_NAMES[match[1]!.trim().toLowerCase()];
    if (region) return region;
  }
  return null;
}

function stripWords(text: string, redundant: ReadonlySet<string>): string | null {
  const kept = text.split(NOTE_SEPARATORS).filter((word) => word !== '' && !redundant.has(word.toLowerCase()));
  return kept.length > 0 ? kept.join(' ') : null;
}

function redundantWords(track: TrackFacts, language: string | null, base = ''): Set<string> {
  const words = new Set<string>();
  const add = (value: string | null | undefined): void => {
    for (const word of (value ?? '').toLowerCase().split(NOTE_SEPARATORS)) if (word !== '') words.add(word);
  };
  add(track.language);
  add(track.languageCode);
  add(track.languageCode?.slice(0, 2));
  add(language);
  add(track.codec);
  add(track.format);
  add(CODEC_NAMES[(track.format ?? track.codec ?? '').toLowerCase()]);
  if (track.codec === 'subrip') add('srt');
  if (track.channels) {
    add(`${track.channels}.0`);
    add(`${track.channels - 1}.1`);
  }
  add('mono stereo stéréo surround');
  add(track.displayTitle?.replace(BRACKETS, ''));
  add(base);
  return words;
}

function channelsLabel(channels: number | null): string | null {
  if (!channels) return null;
  if (channels === 1) return copy.tracks.mono;
  if (channels === 2) return copy.tracks.stereo;
  return CHANNEL_LAYOUTS[channels] || copy.tracks.channels(channels);
}

function formatLabel(track: TrackFacts): string | null {
  const codec = (track.format ?? track.codec ?? '').toLowerCase();
  if (codec === '') return null;
  return codecName(codec);
}

interface Notes {
  commentary: boolean;
  by: string | null;
  other: string | null;
}

function notesOf(track: TrackFacts, language: string | null): Notes {
  const title = (track.title ?? '').replace(BRACKETS, '').trim();
  if (title === '') return { commentary: false, by: null, other: null };
  if (COMMENTARY.test(title)) {
    const by = COMMENTARY_BY.exec(title)?.[1] ?? title.replace(COMMENTARY_FILLER, ' ');
    const name = by.replace(COMMENTARY_FILLER, ' ').split(/\s+/).filter(Boolean).join(' ');
    return { commentary: true, by: name === '' ? null : name, other: null };
  }
  const redundant = redundantWords(track, language);
  const cleaned = title.replace(FORCED_WORD, ' ').replace(SDH_WORD, ' ').replace(DESCRIPTIVE_WORD, ' ');
  return { commentary: false, by: null, other: stripWords(cleaned, redundant) };
}

function qualifiers(track: TrackFacts, notes: Notes): string[] {
  const title = track.title ?? '';
  const found: Array<string | null> = [
    notes.commentary ? copy.tracks.commentary : null,
    track.forced || FORCED_WORD.test(title) ? copy.tracks.forcedShort : null,
    track.hearingImpaired || SDH_WORD.test(title) || CAPTIONS_TAG.test(`${title} ${track.displayTitle ?? ''}`)
      ? copy.tracks.sdh
      : null,
    DESCRIPTIVE_WORD.test(title) ? copy.tracks.descriptive : null,
  ];
  return found.filter((value): value is string => value !== null);
}

function headingOf(track: TrackFacts, notes: Notes): string {
  return [languageName(track) ?? copy.tracks.unknown, ...qualifiers(track, notes)].join(' · ');
}

export function trackHeading(track: TrackFacts): string {
  return headingOf(track, notesOf(track, languageName(track)));
}

export function trackText(track: PlexTrack): TrackText {
  const language = languageName(track);
  const notes = notesOf(track, language);
  const technical =
    track.kind === 'audio'
      ? [formatLabel(track), channelsLabel(track.channels)].filter(Boolean).join(' ')
      : formatLabel(track);
  const detail = [regionOf(track), technical === '' ? null : technical, notes.by, notes.other]
    .filter(Boolean)
    .join(' · ');
  return { title: headingOf(track, notes), detail: detail === '' ? null : detail };
}

export function releaseLabel(release: EpisodeRelease, now: Date): string {
  const label = `S${release.season} · É${release.episode}`;
  const [year, month, day] = release.date.split('-').map(Number);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (release.date === localDay(now)) return copy.release.next(label, copy.release.today);
  if (release.date === localDay(tomorrow)) return copy.release.next(label, copy.release.tomorrow);
  const text = copy.release.day(new Date(year, month - 1, day).getDay(), day, month - 1);
  return copy.release.next(label, year === now.getFullYear() ? text : `${text} ${year}`);
}

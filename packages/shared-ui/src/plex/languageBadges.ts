// Pastilles de langue d'un film ou d'un épisode (ticket 04, « Pastilles de langue ») : VF, VA, VO
// et ST FR, calculées sur les pistes de la Part Plex, jamais sur les métadonnées. Fonction pure,
// sans interface : les cartes et la fiche l'afficheront au ticket 04.

/** Piste d'une Part Plex (`Media[].Part[].Stream[]`), réduite à ce qui sert ici. */
export interface PlexStream {
  /** 1 = vidéo, 2 = audio, 3 = sous-titres. */
  streamType: number;
  /** BCP 47, par exemple « fr-FR ». Prioritaire sur languageCode. */
  languageTag?: string;
  /** ISO 639-2, par exemple « fra », « eng », « und ». */
  languageCode?: string;
  /** Sous-titre forcé (Plex renvoie 1, true ou « 1 »). */
  forced?: boolean | number | string;
}

export type LanguageBadge = 'VF' | 'VA' | 'VO' | 'ST FR';

const AUDIO = 2;
const SUBTITLE = 3;
// Langue inconnue : « und » d'ISO 639-2, réduit à ses deux premières lettres.
const UNKNOWN = new Set(['', 'un']);

/** Langue d'une piste : languageTag sinon languageCode, deux premières lettres, en minuscules. */
function language(stream: PlexStream): string {
  return (stream.languageTag || stream.languageCode || '').slice(0, 2).toLowerCase();
}

const isForced = (forced: PlexStream['forced']): boolean => forced === true || forced === 1 || forced === '1';

/**
 * Règle (ticket 04) :
 * - audio fr → VF ; audio en → VA ; autre audio → VO ;
 * - plusieurs audios → chaque pastille une fois, dans l'ordre VF · VA · VO ;
 * - pas d'audio fr mais un sous-titre fr non forcé → ST FR en plus ;
 * - audio de langue inconnue (und, un) ou absent → aucune pastille.
 */
export function languageBadges(streams: readonly PlexStream[]): LanguageBadge[] {
  const audio = streams
    .filter((s) => s.streamType === AUDIO)
    .map(language)
    .filter((lang) => !UNKNOWN.has(lang));
  if (audio.length === 0) return [];

  const hasFr = audio.includes('fr');
  const badges: LanguageBadge[] = [];
  if (hasFr) badges.push('VF');
  if (audio.includes('en')) badges.push('VA');
  if (audio.some((lang) => lang !== 'fr' && lang !== 'en')) badges.push('VO');

  const frSubtitle = streams.some((s) => s.streamType === SUBTITLE && language(s) === 'fr' && !isForced(s.forced));
  if (!hasFr && frSubtitle) badges.push('ST FR');
  return badges;
}

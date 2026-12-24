import { readFileSync } from 'fs';
import { join } from 'path';
import { parseItems, parseMetadata, showLevel, streamsOf, type PlexItem } from '@lucarne/plex';
import {
  cardAccessibleName,
  cardCaption,
  episodeLabel,
  fileSummary,
  formatClock,
  formatCount,
  formatDuration,
  languagePhrase,
  emptyFilteredLabel,
  libraryCountLabel,
  progressRatio,
  qualityLabel,
  sortLetter,
  ratingLabel,
  remainingLabel,
  trackSummary,
} from '@lucarne/shared-ui/src/format';
import { NO_FILTERS, filtersActive, serverFilter } from '@lucarne/shared-ui/src/plex/libraryFilters';
import { BADGE_CONCURRENCY, createBadgeLoader } from '@lucarne/shared-ui/src/plex/badgeLoader';
import { resetPlaybackActivity, setPlaybackActive } from '@lucarne/shared-ui/src/plex/playbackActivity';
import { forgetPrefetched, prefetchBackdrop } from '@lucarne/shared-ui/src/utils/prefetch';
import { languageBadges } from '@lucarne/shared-ui/src/plex/languageBadges';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, '../../../packages/plex/test/fixtures', `${name}.json`), 'utf8'));

const movie = parseMetadata(fixture('metadata-movie')) as PlexItem;
const original = parseMetadata(fixture('metadata-original-version')) as PlexItem;
const [resumeMovie, resumeEpisode] = parseItems(fixture('hub-continue-watching'));

describe('pastilles de langue sur des réponses /library/metadata/:id', () => {
  it('audio fr et en avec sous-titres fr : VF et VA, sans ST FR', () => {
    expect(languageBadges(streamsOf(movie))).toEqual(['VF', 'VA']);
  });

  it('audio en seul, sous-titre fr non forcé (forced: 0), languageCode seul : VA et ST FR', () => {
    expect(languageBadges(streamsOf(original))).toEqual(['VA', 'ST FR']);
  });

  it('dit la langue en clair pour le nom accessible de la carte', () => {
    expect(languagePhrase(['VF'])).toBe('version française');
    expect(languagePhrase(['VA', 'ST FR'])).toBe('version originale anglaise, sous-titres français');
    expect(languagePhrase([])).toBe('');
  });
});

describe('formats', () => {
  it('durée : minutes sous l’heure, heures et minutes au-delà', () => {
    expect(formatDuration(32 * 60000)).toBe('32 min');
    expect(formatDuration(112 * 60000)).toBe('1 h 52');
    expect(formatDuration(120 * 60000)).toBe('2 h 00');
    expect(formatDuration(1000)).toBe('1 min');
  });

  it('horloge de reprise', () => {
    expect(formatClock(41 * 60000 + 12000)).toBe('41:12');
    expect(formatClock(3723000)).toBe('1:02:03');
    expect(formatClock(0)).toBe('0:00');
  });

  it('progression et temps restant', () => {
    expect(progressRatio(resumeMovie)).toBeCloseTo(0.343, 3);
    expect(remainingLabel(resumeMovie)).toBe('encore 1 h 19');
    expect(remainingLabel(resumeEpisode)).toBe('encore 32 min');
    expect(progressRatio({ ...resumeMovie, viewOffset: null })).toBeNull();
    expect(progressRatio({ ...resumeMovie, viewOffset: 99999999 })).toBe(1);
    expect(remainingLabel({ ...resumeMovie, viewOffset: resumeMovie.duration })).toBeNull();
  });

  it('étiquette d’épisode et qualité', () => {
    expect(episodeLabel(resumeEpisode)).toBe('S2 · É4');
    expect(episodeLabel({ ...resumeEpisode, parentIndex: null })).toBe('É4');
    expect(episodeLabel(resumeMovie)).toBeNull();
    expect(qualityLabel('4k')).toBe('4K');
    expect(qualityLabel('1080')).toBe('1080p');
    expect(qualityLabel('sd')).toBe('SD');
    expect(qualityLabel('autre')).toBeNull();
    expect(qualityLabel(undefined)).toBeNull();
  });

  it('légende des cartes selon la rangée', () => {
    expect(cardCaption(resumeEpisode, 'resume')).toEqual({ title: 'Les Tilleuls', detail: 'S2 · É4 · encore 32 min' });
    expect(cardCaption(resumeEpisode, 'landscape')).toEqual({
      title: 'Les Tilleuls',
      detail: 'S2 · É4 · Le retour des marées',
    });
    expect(cardCaption(resumeMovie, 'resume')).toEqual({ title: 'La Lanterne du phare', detail: 'encore 1 h 19' });
    expect(cardCaption(resumeMovie, 'poster')).toEqual({ title: 'La Lanterne du phare', detail: '2019' });
    expect(cardCaption(showLevel(resumeEpisode), 'poster')).toEqual({ title: 'Les Tilleuls', detail: '' });
  });

  it('nom accessible de la carte : titre, détail et langue en clair', () => {
    const caption = cardCaption(original, 'poster');
    expect(cardAccessibleName(caption, languageBadges(streamsOf(original)))).toBe(
      'L’Orage de juin, 2018, version originale anglaise, sous-titres français',
    );
  });

  it('résumé des pistes : audio et sous-titres, forcé signalé', () => {
    expect(trackSummary(movie)).toEqual({
      audio: 'Français, Anglais',
      subtitles: 'Français · Forcés, Français, Anglais',
    });
    expect(trackSummary({ ...movie, media: [] })).toEqual({ audio: 'Aucun', subtitles: 'Aucun' });
  });
});

describe('chargeur de pastilles', () => {
  const bare = (ratingKey: string): PlexItem => ({ ...resumeMovie, ratingKey, media: [] });

  it('calcule tout de suite quand les pistes sont dans la réponse, et ignore les séries', () => {
    const loader = createBadgeLoader({ metadata: jest.fn() });
    expect(loader.peek(movie)).toEqual(['VF', 'VA']);
    expect(loader.peek(showLevel(resumeEpisode))).toEqual([]);
  });

  it('va chercher la fiche une seule fois, avec trois requêtes au plus en parallèle', async () => {
    let running = 0;
    let peak = 0;
    const metadata = jest.fn(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return movie;
    });
    const loader = createBadgeLoader({ metadata });
    const items = ['1', '2', '3', '4', '5', '6'].map(bare);
    const first = await Promise.all(items.map((item) => loader.load(item)));
    expect(first.every((badges) => badges.join() === 'VF,VA')).toBe(true);
    expect(peak).toBeLessThanOrEqual(3);
    expect(metadata).toHaveBeenCalledTimes(6);
    await loader.load(items[0]);
    await Promise.all([loader.load(bare('7')), loader.load(bare('7'))]);
    expect(metadata).toHaveBeenCalledTimes(7);
    expect(loader.peek(items[0])).toEqual(['VF', 'VA']);
  });

  it('annule la requête en vol et retire de la file les cartes démontées', async () => {
    const signals = new Map<string, AbortSignal | undefined>();
    const metadata = jest.fn(
      (ratingKey: string, signal?: AbortSignal) =>
        new Promise<PlexItem | null>((resolve, reject) => {
          signals.set(ratingKey, signal);
          signal?.addEventListener('abort', () => reject(new Error('annulé')));
          if (ratingKey === 'fin') resolve(movie);
        }),
    );
    const loader = createBadgeLoader({ metadata });
    const controllers = ['1', '2', '3', '4', '5'].map(() => new AbortController());
    const loads = ['1', '2', '3', '4', '5'].map((key, index) => loader.load(bare(key), controllers[index].signal));
    expect(metadata).toHaveBeenCalledTimes(3);
    controllers[3].abort();
    controllers[4].abort();
    controllers[2].abort();
    expect(signals.get('5')).toBeUndefined();
    expect(signals.get('3')?.aborted).toBe(true);
    await Promise.all([loads[2], loads[3], loads[4]]);
    expect(metadata).toHaveBeenCalledTimes(3);
    expect(loader.peek(bare('3'))).toBeUndefined();
    expect(loader.peek(bare('4'))).toBeUndefined();
    controllers[0].abort();
    controllers[1].abort();
    await Promise.all(loads);
    expect(metadata).toHaveBeenCalledTimes(3);
  });

  it('garde la requête tant qu’une carte l’attend encore', async () => {
    const metadata = jest.fn(async (_key: string, signal?: AbortSignal) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (signal?.aborted) throw new Error('annulé');
      return movie;
    });
    const loader = createBadgeLoader({ metadata });
    const first = new AbortController();
    const second = new AbortController();
    const a = loader.load(bare('8'), first.signal);
    const b = loader.load(bare('8'), second.signal);
    first.abort();
    expect(await b).toEqual(['VF', 'VA']);
    await a;
    expect(metadata).toHaveBeenCalledTimes(1);
    expect(loader.peek(bare('8'))).toEqual(['VF', 'VA']);
  });

  it('n’abandonne aucune demande d’une carte encore affichée, même avec une longue file', async () => {
    const started: string[] = [];
    const releases: (() => void)[] = [];
    const metadata = jest.fn(
      (ratingKey: string) =>
        new Promise<PlexItem | null>((resolve) => {
          started.push(ratingKey);
          releases.push(() => resolve(movie));
        }),
    );
    const loader = createBadgeLoader({ metadata });
    const keys = Array.from({ length: BADGE_CONCURRENCY + 40 }, (_, index) => `k${index}`);
    const loads = keys.map((key) => loader.load(bare(key)));
    expect(started).toHaveLength(BADGE_CONCURRENCY);
    while (releases.length > 0) {
      releases.shift()?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(metadata).toHaveBeenCalledTimes(keys.length);
    const results = await Promise.all(loads);
    expect(results.every((badges) => badges.length > 0)).toBe(true);
  });

  it('rend aucune pastille quand la requête échoue, sans planter', async () => {
    const loader = createBadgeLoader({
      metadata: jest.fn(async () => {
        throw new Error('réseau');
      }),
    });
    expect(await loader.load(bare('9'))).toEqual([]);
  });

  it('suspend les requêtes pendant une lecture vidéo puis reprend à la fin', async () => {
    resetPlaybackActivity();
    const metadata = jest.fn(async () => movie);
    const loader = createBadgeLoader({ metadata });
    setPlaybackActive(true);
    try {
      const pending = loader.load(bare('10'));
      expect(metadata).not.toHaveBeenCalled();
      expect(prefetchBackdrop({ uri: 'https://exemple.invalid', token: 't' }, '/art/1')).toBe(false);
      setPlaybackActive(false);
      expect(await pending).toEqual(['VF', 'VA']);
      expect(metadata).toHaveBeenCalledTimes(1);
    } finally {
      resetPlaybackActivity();
      forgetPrefetched();
    }
  });
});

describe('fiche film : classification et fichier', () => {
  it('retire le préfixe de pays de la classification et ignore le vide', () => {
    expect(ratingLabel('fr/Tous publics')).toBe('Tous publics');
    expect(ratingLabel('TP')).toBe('TP');
    expect(ratingLabel('')).toBeNull();
    expect(ratingLabel('fr/ ')).toBeNull();
    expect(ratingLabel(null)).toBeNull();
  });

  it('résume le fichier : résolution, codec vidéo, conteneur', () => {
    expect(fileSummary(movie)).toBe('4K · HEVC · MKV');
    expect(fileSummary({ ...movie, media: [] })).toBeNull();
    expect(
      fileSummary({
        ...movie,
        media: [{ ...movie.media[0], videoResolution: null, videoCodec: null, container: null, parts: [] }],
      }),
    ).toBeNull();
  });
});

describe('compteurs de bibliothèque', () => {
  it('sépare les milliers par une espace fine insécable', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1000)).toBe('1\u202f000');
    expect(formatCount(1234)).toBe('1\u202f234');
    expect(formatCount(312000)).toBe('312\u202f000');
    expect(formatCount(1234567)).toBe('1\u202f234\u202f567');
  });

  it('s’accorde comme Intl fr-FR', () => {
    const intl = new Intl.NumberFormat('fr-FR');
    for (const value of [0, 7, 999, 1000, 12345, 123456, 9999999]) {
      expect(formatCount(value).replace(/\u202f/g, ' ')).toBe(intl.format(value).replace(/[\u202f\u00a0]/g, ' '));
    }
  });

  it('met le singulier à 0 et 1, le pluriel à partir de 2', () => {
    expect(libraryCountLabel('movie', 0)).toBe('0\u00a0film');
    expect(libraryCountLabel('movie', 1)).toBe('1\u00a0film');
    expect(libraryCountLabel('movie', 2)).toBe('2\u00a0films');
    expect(libraryCountLabel('movie', 1234)).toBe('1\u202f234\u00a0films');
    expect(libraryCountLabel('show', 0)).toBe('0\u00a0série');
    expect(libraryCountLabel('show', 1)).toBe('1\u00a0série');
    expect(libraryCountLabel('show', 312)).toBe('312\u00a0séries');
  });

  it('ne donne aucun nombre tant que le total n’est pas connu', () => {
    expect(libraryCountLabel('movie', null)).toBeNull();
    expect(libraryCountLabel('show', undefined)).toBeNull();
    expect(libraryCountLabel('movie', Number.NaN)).toBeNull();
    expect(libraryCountLabel('movie', -1)).toBeNull();
  });
});

describe('lettre d’index de la grille', () => {
  const letter = (title: string, titleSort?: string | null) => sortLetter({ title, titleSort });

  it('prend la première lettre en capitale', () => {
    expect(letter('avatar')).toBe('A');
    expect(letter('Zorro')).toBe('Z');
  });

  it('préfère titleSort au titre, tel que Plex le donne', () => {
    expect(letter('The Matrix', 'matrix')).toBe('M');
    expect(letter('L’Orage de juin', 'orage de juin')).toBe('O');
    expect(letter('The Matrix', null)).toBe('T');
    expect(letter('The Matrix', '')).toBe('T');
  });

  it('ne retire aucun article de son propre chef', () => {
    expect(letter('The Matrix', 'The Matrix')).toBe('T');
    expect(letter('L’Orage de juin')).toBe('L');
  });

  it('replie les accents', () => {
    expect(letter('Été indien')).toBe('E');
    expect(letter('Àcheval')).toBe('A');
    expect(letter('Ôde', 'ôde')).toBe('O');
    expect(letter('Ça')).toBe('C');
    expect(letter('Œuvre')).toBe('O');
    expect(letter('œil')).toBe('O');
    expect(letter('Æon Flux')).toBe('A');
    expect(letter('Øresund')).toBe('O');
    expect(letter('Ça', 'ça')).toBe('C');
    expect(letter('ß-Test')).toBe('S');
    expect(letter('ﬁn')).toBe('F');
    expect(letter('ǆ')).toBe('D');
    expect(letter('Łódź')).toBe('L');
  });

  it('range chiffres et symboles sous #', () => {
    expect(letter('2001 : l’odyssée')).toBe('#');
    expect(letter('12 hommes en colère')).toBe('#');
    expect(letter('¿Quién?')).toBe('#');
    expect(letter('« Guillemets »')).toBe('#');
    expect(letter('…')).toBe('#');
  });

  it('ignore les espaces de tête et rend null sans texte', () => {
    expect(letter('  bonjour')).toBe('B');
    expect(letter('')).toBeNull();
    expect(letter('   ', '  ')).toBeNull();
    expect(letter('Zorro', '   ')).toBe('Z');
    expect(letter('Zorro', '')).toBe('Z');
  });

  it('range les écritures non latines sous #', () => {
    expect(letter('Ёлка')).toBe('#');
    expect(letter('Ωmega')).toBe('#');
    expect(letter('千と千尋の神隠し')).toBe('#');
  });
});

describe('compteurs et filtres vu, non vu, VF', () => {
  const NB = '\u00a0';

  it('accorde « vu » et « non vu » avec le nom : films au masculin, séries au féminin', () => {
    expect(libraryCountLabel('movie', 210, { watched: 'unwatched' })).toBe(`210${NB}films non vus`);
    expect(libraryCountLabel('movie', 430, { watched: 'watched' })).toBe(`430${NB}films vus`);
    expect(libraryCountLabel('show', 96, { watched: 'unwatched' })).toBe(`96${NB}séries non vues`);
    expect(libraryCountLabel('show', 64, { watched: 'watched' })).toBe(`64${NB}séries vues`);
  });

  it('singulier à 0 et 1, pluriel dès 2', () => {
    expect(libraryCountLabel('movie', 1, { watched: 'unwatched' })).toBe(`1${NB}film non vu`);
    expect(libraryCountLabel('movie', 0, { watched: 'watched' })).toBe(`0${NB}film vu`);
    expect(libraryCountLabel('show', 1, { watched: 'watched' })).toBe(`1${NB}série vue`);
    expect(libraryCountLabel('show', 0, { watched: 'unwatched' })).toBe(`0${NB}série non vue`);
    expect(libraryCountLabel('show', 2, { watched: 'unwatched' })).toBe(`2${NB}séries non vues`);
  });

  it('ajoute « en VF » après le filtre vu, jamais pour les séries', () => {
    expect(libraryCountLabel('movie', 24, { watched: 'unwatched', vf: true })).toBe(`24${NB}films non vus en VF`);
    expect(libraryCountLabel('movie', 150, { vf: true })).toBe(`150${NB}films en VF`);
    expect(libraryCountLabel('movie', 1, { vf: true })).toBe(`1${NB}film en VF`);
    expect(libraryCountLabel('show', 5, { vf: true })).toBe(`5${NB}séries`);
    expect(libraryCountLabel('movie', 640, { watched: 'all', vf: false })).toBe(`640${NB}films`);
  });

  it('pas de nombre sans total, filtres ou non', () => {
    expect(libraryCountLabel('movie', null, { watched: 'unwatched' })).toBeNull();
  });

  it('messages de liste vide accordés', () => {
    expect(emptyFilteredLabel('show', { watched: 'unwatched' })).toBe('Aucune série non vue');
    expect(emptyFilteredLabel('show', { watched: 'watched' })).toBe('Aucune série vue');
    expect(emptyFilteredLabel('movie', { watched: 'unwatched' })).toBe('Aucun film non vu');
    expect(emptyFilteredLabel('movie', { vf: true })).toBe('Aucun film en VF');
    expect(emptyFilteredLabel('movie', { watched: 'watched', vf: true })).toBe('Aucun film vu en VF');
  });

  it('traduit les filtres en paramètres Plex', () => {
    expect(filtersActive(NO_FILTERS)).toBe(false);
    expect(serverFilter('movie', NO_FILTERS)).toBeUndefined();
    expect(serverFilter('movie', { watched: 'unwatched', vf: false })).toEqual({ unwatched: true });
    expect(serverFilter('movie', { watched: 'watched', vf: false })).toEqual({ unwatched: false });
    expect(serverFilter('movie', { watched: 'unwatched', vf: true })).toEqual({
      audioLanguage: 'fr',
      unwatched: true,
    });
    expect(serverFilter('show', { watched: 'all', vf: true })).toBeUndefined();
    expect(serverFilter('show', { watched: 'watched', vf: true })).toEqual({ unwatched: false });
  });
});

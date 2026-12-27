import React, { useCallback, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import { foldText, indexLetter, letterStarts, type PlexItem, type PlexLibraryKind } from '@lucarne/plex';
import { AccessibilityProvider, type SystemAccessibility } from '../accessibility/AccessibilityProvider';
import Backdrop from '../components/Backdrop';
import ChoiceButton from '../components/ChoiceButton';
import FocusablePressable from '../components/FocusablePressable';
import MediaCard from '../components/MediaCard';
import LibrarySheet, { type BrowseColumn } from '../components/LibrarySheet';
import Material from '../components/Material';
import SheetPresence from '../components/SheetPresence';
import TracksSheet from '../components/TracksSheet';
import { filmReel, filmReelWorst } from './pistesFixtures';
import { DetailView, firstSeasonKey } from '../screens/DetailScreen';
import { HomeContentView, type HomeData } from '../screens/HomeContent';
import { LibraryContentView } from '../screens/LibraryContent';
import { SearchView } from '../screens/SearchScreen';
import { NO_FILTERS, type LibraryFilters } from '../plex/libraryFilters';
import type { GenresState } from '../plex/useGenres';
import { isWatched } from '../plex/watched';
import { NO_RESULTS, announceOf, type SearchState } from '../plex/useSearch';
import { searchWorst } from './donnees';
import LecteurPreview, { type LecteurApercu } from './lecteurPreview';
import { resumeIndex } from '../format';
import { MainView, type HomeBackdropState } from '../screens/HomeScreen';
import { SettingsView } from '../screens/SettingsScreen';
import { colors, gradientStyle, layout, radius, space, textStyle, ux } from '../theme';

const ARTWORK_WIDTH = 384;
const ARTWORK_HEIGHT = 216;
const HUE_STOPS = 3;

export type ApercuName =
  | 'grille'
  | 'grille-contraste'
  | 'grille-series'
  | 'grille-tri'
  | 'grille-pire'
  | 'accueil-contraste'
  | 'etats'
  | 'reglages'
  | 'accueil'
  | 'fonds'
  | 'fonds-pire'
  | 'pistes'
  | 'pistes-pire'
  | 'fiche'
  | 'fiche-pire'
  | 'fiche-episode'
  | 'fiche-episode-pire'
  | 'fiche-serie'
  | 'fiche-serie-pire'
  | 'recherche-vide'
  | 'recherche-resultats'
  | 'recherche-rafraichi'
  | 'recherche-attente'
  | 'recherche-aucun'
  | 'recherche-erreur'
  | 'recherche-filtre'
  | 'recherche-pire'
  | LecteurApercu;

const APERCUS: readonly string[] = [
  'grille',
  'grille-contraste',
  'grille-series',
  'grille-tri',
  'grille-pire',
  'accueil-contraste',
  'etats',
  'reglages',
  'accueil',
  'fonds',
  'fonds-pire',
  'pistes',
  'pistes-pire',
  'fiche',
  'fiche-pire',
  'fiche-episode',
  'fiche-episode-pire',
  'fiche-serie',
  'fiche-serie-pire',
  'recherche-vide',
  'recherche-resultats',
  'recherche-rafraichi',
  'recherche-attente',
  'recherche-aucun',
  'recherche-erreur',
  'recherche-filtre',
  'recherche-pire',
  'lecteur',
  'lecteur-episode',
  'lecteur-defilement',
  'lecteur-pire',
];

interface WebLocation {
  search: string;
}
const webLocation = (): WebLocation | undefined =>
  __DEV__ && Platform.OS === 'web' ? (globalThis as { location?: WebLocation }).location : undefined;

export function currentApercu(): ApercuName | null {
  const match = /[?&]apercu=([^&]*)/.exec(webLocation()?.search ?? '');
  return match && (APERCUS as readonly string[]).includes(match[1]) ? (match[1] as ApercuName) : null;
}

function artwork(top: string, middle: string, bottom: string): string {
  const stops = [top, middle, bottom]
    .map((color, index) => `<stop offset='${index / (HUE_STOPS - 1)}' stop-color='${color}'/>`)
    .join('');
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${ARTWORK_WIDTH}' height='${ARTWORK_HEIGHT}' viewBox='0 0 100 56'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'>${stops}</linearGradient></defs>` +
    `<rect width='100' height='56' fill='url(#g)'/><circle cx='30' cy='26' r='8' fill='#E8C3A0'/>` +
    `<path d='M0 40 Q30 30 60 40 T100 38 V56 H0Z' fill='#1F2A44'/></svg>`;
  return `data:image/svg+xml;base64,${(globalThis as unknown as { btoa: (text: string) => string }).btoa(svg)}`;
}

const BACKDROP_WIDTH = 1280;
const BACKDROP_HEIGHT = 720;

function backdropArt(): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${BACKDROP_WIDTH}' height='${BACKDROP_HEIGHT}' viewBox='0 0 160 90'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#6F86B8'/>` +
    `<stop offset='0.55' stop-color='#D79C7C'/><stop offset='1' stop-color='#3A4766'/></linearGradient></defs>` +
    `<rect width='160' height='90' fill='url(#g)'/><circle cx='118' cy='30' r='14' fill='#F3D2A8'/>` +
    `<path d='M0 62 Q40 44 80 60 T160 56 V90 H0Z' fill='#27324F'/>` +
    `<path d='M0 76 Q50 64 100 76 T160 72 V90 H0Z' fill='#161D31'/></svg>`;
  return `data:image/svg+xml;base64,${(globalThis as unknown as { btoa: (text: string) => string }).btoa(svg)}`;
}

const base: PlexItem = {
  ratingKey: '0',
  type: 'episode',
  title: 'Les Tilleuls',
  year: null,
  summary: '',
  duration: 3000000,
  viewOffset: 1080000,
  viewCount: 0,
  thumb: null,
  art: null,
  genre: null,
  contentRating: null,
  index: 4,
  parentIndex: 2,
  parentRatingKey: null,
  parentTitle: null,
  parentThumb: null,
  grandparentRatingKey: null,
  grandparentTitle: 'Les Tilleuls',
  grandparentThumb: null,
  grandparentArt: null,
  leafCount: null,
  viewedLeafCount: null,
  childCount: null,
  media: [],
};

const episode = (key: string): PlexItem => ({
  ...base,
  ratingKey: key,
  thumb: artwork('#5B6B8C', '#C28F7A', '#2A3550'),
});

const movie = (key: string, title: string): PlexItem => ({
  ...base,
  ratingKey: key,
  type: 'movie',
  title,
  year: 2019,
  viewOffset: null,
  duration: 6000000,
  thumb: artwork('#6A4F78', '#7A5A86', '#3C2E4D'),
  index: null,
  parentIndex: null,
});

const system = (contrast: boolean): SystemAccessibility => ({
  reduceMotion: async () => false,
  highContrast: async () => contrast,
});

const noop = () => undefined;

interface SlotProps {
  label: string;
  focused: boolean;
  contrast?: boolean;
  children: React.ReactNode;
}

function Slot({ label, focused, contrast = false, children }: SlotProps) {
  return (
    <AccessibilityProvider system={system(contrast)}>
      <SpatialNavigationRoot isActive={focused}>
        <View style={styles.slot}>
          <Text style={styles.slotLabel}>{label}</Text>
          <SpatialNavigationView direction="horizontal">
            {focused ? <DefaultFocus>{children}</DefaultFocus> : children}
          </SpatialNavigationView>
        </View>
      </SpatialNavigationRoot>
    </AccessibilityProvider>
  );
}

const BUTTON_PANEL_WIDTH = 520;
const BUTTON_PANEL_HEIGHT = 112;

const MATERIAL_HEIGHT = 240;
const MATERIAL_BOTTOM = 80;

function Fonds({ worst }: { worst: boolean }) {
  const art = worst ? null : backdropArt();
  return (
    <View style={styles.fonds} testID="apercu-fonds">
      <Backdrop path={art} />
      <View style={styles.fondsText}>
        <Text style={styles.over}>{worst ? 'Sans image de fond' : 'Films'}</Text>
        <Text style={styles.heroTitle}>Les Tilleuls</Text>
      </View>
      <Material path={art} style={styles.fondsMaterial}>
        <View style={styles.materialRow}>
          <Text style={styles.materialLabel}>Fichier</Text>
          <Text style={styles.materialText}>MKV · 1080p · 4,2 Go, lu tel quel, sans conversion</Text>
        </View>
        <View style={styles.materialRow}>
          <Text style={styles.materialLabel}>Audio</Text>
          <Text style={styles.materialText}>Français · 5.1</Text>
        </View>
        <View style={styles.materialRow}>
          <Text style={styles.materialLabel}>Sous-titres</Text>
          <Text style={styles.materialText}>Aucun</Text>
        </View>
      </Material>
    </View>
  );
}

const stream = (id: number, streamType: number, displayTitle: string) => ({
  id,
  streamType,
  language: null,
  codec: null,
  channels: null,
  displayTitle,
  selected: false,
});

const ficheFilm = (): PlexItem => ({
  ...movie('900', 'Vent d’ouest'),
  year: 2024,
  duration: 6720000,
  viewOffset: 2472000,
  summary:
    'Une gardienne de phare reçoit la visite d’un frère qu’elle n’a pas vu depuis vingt ans. ' +
    'Une tempête les enferme trois jours sur l’île, avec ce qu’ils ne se sont jamais dit.',
  art: backdropArt(),
  genre: 'Drame',
  contentRating: 'fr/Tous publics',
  media: [
    {
      id: 1,
      videoResolution: '4k',
      container: 'mkv',
      videoCodec: 'hevc',
      audioCodec: 'eac3',
      bitrate: null,
      videoProfile: null,
      parts: [
        {
          id: 1,
          key: null,
          duration: null,
          container: 'mkv',
          streams: [
            stream(1, 2, 'Français 5.1'),
            stream(2, 2, 'Anglais 5.1'),
            stream(3, 3, 'Français'),
            stream(4, 3, 'Français pour sourds et malentendants'),
          ],
        },
      ],
    },
  ],
});

const ficheFilmPire = (): PlexItem => ({
  ...ficheFilm(),
  title: 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes',
  summary: '',
  art: null,
  genre: 'Science-fiction et fantastique',
  media: [],
});

function Fiche({ worst }: { worst: boolean }) {
  return (
    <View style={styles.fonds} testID="apercu-fiche">
      <DetailView
        item={worst ? ficheFilmPire() : ficheFilm()}
        seasons={[]}
        seasonKey={null}
        episodes={{ status: 'ready', data: [] }}
        onSeason={noop}
        onEpisode={noop}
        onBack={noop}
        onRetryEpisodes={noop}
      />
    </View>
  );
}

const ficheEpisode = (): PlexItem => ({
  ...ficheFilm(),
  ratingKey: 'ep1',
  type: 'episode',
  title: 'La fête du village',
  year: 2022,
  duration: 3600000,
  viewOffset: 1080000,
  genre: null,
  contentRating: null,
  index: 1,
  parentIndex: 1,
  grandparentTitle: 'Les Tilleuls',
  grandparentRatingKey: 'show',
  art: null,
  grandparentArt: backdropArt(),
  thumb: artwork('#5B6B8C', '#C28F7A', '#2A3550'),
});

const ficheEpisodePire = (): PlexItem => ({
  ...ficheEpisode(),
  title: 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes',
  grandparentTitle: 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes',
  viewOffset: null,
  summary: '',
  grandparentArt: null,
  thumb: null,
  media: [],
});

const RELEASE = { season: 12, episode: 148, date: '2030-09-25' };

function FicheEpisode({ worst }: { worst: boolean }) {
  return (
    <View style={styles.fonds} testID="apercu-fiche-episode">
      <DetailView
        item={worst ? ficheEpisodePire() : ficheEpisode()}
        seasons={[]}
        seasonKey={null}
        episodes={{ status: 'ready', data: [] }}
        onSeason={noop}
        onEpisode={noop}
        onBack={noop}
        onRetryEpisodes={noop}
        release={RELEASE}
      />
    </View>
  );
}

const EPISODE_ART: readonly (readonly [string, string, string])[] = [
  ['#6A5578', '#4B3B5E', '#2A2138'],
  ['#3C5470', '#5A7388', '#1E2C3C'],
  ['#8A6B45', '#5A4630', '#2B2218'],
  ['#4A4F8C', '#3B3E6E', '#20233F'],
  ['#5C7048', '#3E4F32', '#1F2918'],
];

const EPISODE_TITLES = [
  'La fête du village',
  'Le four à bois',
  'Retour de Lyon',
  'L’inventaire',
  'Les vendanges',
  'Le comité des fêtes',
  'Une lettre de Valence',
  'La dernière fournée',
];

const WORST_EPISODES = 40;
const WORST_NO_IMAGE = 6;
const LONG_EPISODE_TITLE =
  'Le long retour des marées sur la Loire et la question jamais posée du grand héritage de la boulangerie';
const LONG_EPISODE_SUMMARY =
  'Jeanne prend la tête du comité des fêtes, et le four tombe en panne la veille du grand repas que tout le village attend depuis des semaines.';

const seasonItem = (index: number, watched: number, total: number): PlexItem => ({
  ...base,
  ratingKey: `s${index}`,
  type: 'season',
  title: `Saison ${index}`,
  index,
  parentIndex: null,
  viewOffset: null,
  duration: null,
  leafCount: total,
  viewedLeafCount: watched,
});

const episodeItem = (season: number, number: number, title: string, summary: string, image: boolean): PlexItem => ({
  ...base,
  ratingKey: `e${season}-${number}`,
  type: 'episode',
  title,
  summary,
  index: number,
  parentIndex: season,
  duration: 2520000,
  viewOffset: season === 2 && number === 4 ? 1080000 : null,
  viewCount: season === 1 || (season === 2 && number < 4) ? 1 : 0,
  thumb: image ? artwork(...EPISODE_ART[(number + season) % EPISODE_ART.length]) : null,
});

const showItem = (worst: boolean): PlexItem => ({
  ...base,
  ratingKey: 'show',
  type: 'show',
  title: worst
    ? 'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes'
    : 'Les Tilleuls',
  year: 2022,
  genre: 'Comédie dramatique',
  summary: worst
    ? ''
    : 'Dans un village de la Drôme, une famille tient la dernière boulangerie du canton et refuse de la vendre.',
  art: backdropArt(),
  viewOffset: null,
  duration: null,
  index: null,
  parentIndex: null,
  grandparentTitle: null,
  media: [
    {
      id: 1,
      videoResolution: '4k',
      container: 'mkv',
      videoCodec: 'hevc',
      audioCodec: 'eac3',
      bitrate: null,
      videoProfile: null,
      parts: [{ id: 1, key: null, duration: null, container: 'mkv', streams: [stream(1, 2, 'Français 5.1')] }],
    },
  ],
});

const showSeasons = (worst: boolean): PlexItem[] =>
  worst ? [seasonItem(1, 2, WORST_EPISODES)] : [seasonItem(1, 8, 8), seasonItem(2, 3, 8), seasonItem(3, 0, 8)];

const showEpisodes = (season: number, worst: boolean): PlexItem[] =>
  worst
    ? Array.from({ length: WORST_EPISODES }, (_, index) =>
        episodeItem(
          season,
          index + 1,
          index % 2 === 0 ? LONG_EPISODE_TITLE : EPISODE_TITLES[index % EPISODE_TITLES.length],
          index % 3 === 0 ? '' : LONG_EPISODE_SUMMARY,
          index + 1 !== WORST_NO_IMAGE,
        ),
      )
    : EPISODE_TITLES.slice(0, season === 3 ? 6 : 8).map((title, index) =>
        episodeItem(season, index + 1, title, index === 3 ? LONG_EPISODE_SUMMARY : `Résumé de ${title}.`, true),
      );

function FicheSerie({ worst }: { worst: boolean }) {
  const seasons = showSeasons(worst);
  const [chosen, setChosen] = useState<string | null>(null);
  const seasonKey = chosen ?? firstSeasonKey(seasons);
  const season = seasons.find((entry) => entry.ratingKey === seasonKey)?.index ?? 1;
  const first = showEpisodes(firstSeasonKey(seasons) === 's1' ? 1 : 2, worst);
  const resume = first[resumeIndex(first)] ?? null;
  const onSeason = useCallback((key: string) => setChosen(key), []);
  return (
    <View style={styles.fonds} testID="apercu-fiche-serie">
      <DetailView
        item={showItem(worst)}
        seasons={seasons}
        seasonKey={seasonKey}
        resume={resume}
        release={RELEASE}
        episodes={{ status: 'ready', data: showEpisodes(season, worst) }}
        onSeason={onSeason}
        onEpisode={noop}
        onBack={noop}
        onRetryEpisodes={noop}
        onPlay={noop}
        onWatched={noop}
      />
    </View>
  );
}

const HERO_SUMMARY =
  'Le village prépare sa fête d’été et Jeanne doit choisir entre la boulangerie de sa mère et le poste qu’on lui offre en ville.';

const heroEpisode = (key: string): PlexItem => ({
  ...episode(key),
  title: 'La fête du village',
  summary: HERO_SUMMARY,
  art: backdropArt(),
});

const accueilData = (): HomeData => ({
  resume: ['11', '12', '13', '14', '15'].map(heroEpisode),
  onDeck: ['21', '22', '23', '24', '25'].map(heroEpisode),
  recent: ['31', '32', '33', '34'].map((key) => movie(key, 'Sept lunes')),
});

function Accueil({ contrast = false }: { contrast?: boolean }) {
  const [data] = useState(accueilData);
  const [backdrop, setBackdrop] = useState<HomeBackdropState>({ path: null, dim: false });
  const onBackdrop = useCallback((path: string | null, dim: boolean) => setBackdrop({ path, dim }), []);
  return (
    <AccessibilityProvider system={system(contrast)}>
      <MainView tab="home" onTab={noop} onSignOut={noop} onSettings={noop} backdrop={backdrop}>
        <HomeContentView
          resource={{ status: 'ready', data }}
          onOpen={noop}
          onPlay={noop}
          onRetry={noop}
          onChangeServer={noop}
          onBackdrop={onBackdrop}
        />
      </MainView>
    </AccessibilityProvider>
  );
}

const GRID_TITLES = [
  '1917 sous la neige',
  '24 heures à Valence',
  'A.I. Intelligence artificielle',
  'Atlas des marées',
  'Avant l’aube',
  'Brume d’avril',
  'Bassin nord',
  'Cap Finistère',
  'Demain la rivière',
  'Été indien',
  'Étés en Drôme',
  'Fenaison',
  'Grand large',
  'Hiver en Vercors',
  'Îles sous le vent',
  'Jours de fête',
  'Kiosque à journaux',
  'La Lanterne du phare',
  'Le Grand Bassin',
  'Les Tilleuls',
  'Minuit passé',
  'Nord-Express',
  'Œuvres choisies',
  'Passage des ormes',
  'Quai numéro sept',
  'Retour de Lyon',
  'Sept lunes',
  'Tempête sur l’île',
  'Un été sans fin',
  'Vent d’ouest',
  'Week-end à Die',
  'Yeux clos',
  'Zénith',
];
const VOLUMES = 4;

const gridTitles = (): string[] =>
  GRID_TITLES.flatMap((title) =>
    Array.from({ length: VOLUMES }, (_, volume) => (volume === 0 ? title : `${title} ${volume + 1}`)),
  ).sort((a, b) => (foldText(a) < foldText(b) ? -1 : 1));

const WATCHED_EVERY = 3;
const STARTED_EVERY = 11;
const SHOW_EPISODES = [4, 14, 2, 93, 1240, 8, 26];

const gridItem = (kind: PlexLibraryKind, title: string, index: number): PlexItem => {
  const started = index % STARTED_EVERY === 5;
  if (kind === 'movie') {
    return {
      ...movie(`g${index}`, title),
      viewCount: index % WATCHED_EVERY === 1 ? 1 : 0,
      viewOffset: started ? 2472000 : null,
      thumb: artwork(...EPISODE_ART[index % EPISODE_ART.length]),
    };
  }
  const leafCount = SHOW_EPISODES[index % SHOW_EPISODES.length];
  return {
    ...movie(`g${index}`, title),
    type: 'show',
    leafCount,
    viewedLeafCount: index % WATCHED_EVERY === 1 ? leafCount : Math.floor(leafCount / WATCHED_EVERY),
    thumb: artwork(...EPISODE_ART[index % EPISODE_ART.length]),
  };
};

const gridLetters = (items: readonly PlexItem[]) =>
  letterStarts(
    items.map((item) => ({ title: indexLetter(item.title) ?? '', size: 1 })),
    items.length,
  );

const APERCU_GENRES: GenresState = {
  status: 'ready',
  genres: [
    'Action',
    'Action et aventure',
    'Animation',
    'Aventure',
    'Biographie',
    'Comédie',
    'Crime',
    'Documentaire',
    'Drame',
    'Fantastique',
    'Histoire',
    'Science-fiction et fantastique',
  ].map((name) => ({ name, keys: [name] })),
};

const LONG_GENRE = 'Science-fiction et fantastique';

interface GrilleProps {
  name: ApercuName;
}

function Grille({ name }: GrilleProps) {
  const kind = name === 'grille-series' ? 'show' : 'movie';
  const [items] = useState(() =>
    gridTitles()
      .map((title, index) => gridItem(kind, title, index))
      .filter((item) => name !== 'grille-pire' || !isWatched(item)),
  );
  const [letters] = useState(() => gridLetters(items));
  const [filters, setFilters] = useState<LibraryFilters>(
    name === 'grille-pire'
      ? { watched: 'unwatched', vf: true, sort: 'released', genre: { name: LONG_GENRE, keys: [LONG_GENRE] } }
      : NO_FILTERS,
  );
  const [browsing, setBrowsing] = useState<BrowseColumn | null>(name === 'grille-tri' ? 'genre' : null);
  const close = useCallback(() => setBrowsing(null), []);
  const byTitle = (filters.sort ?? 'title') === 'title';
  return (
    <AccessibilityProvider system={system(name === 'grille-contraste')}>
      <View style={styles.fonds}>
        <MainView
          tab={kind === 'show' ? 'shows' : 'movies'}
          onTab={noop}
          onSignOut={noop}
          onSettings={noop}
          isActive={browsing === null}>
          <LibraryContentView
            kind={kind}
            state={{ status: 'ready', library: { key: '1', title: 'Films', kind }, items, total: items.length }}
            onOpen={noop}
            onLoadMore={noop}
            onRetry={noop}
            onChangeServer={noop}
            filters={filters}
            onFilters={setFilters}
            onBrowse={setBrowsing}
            letters={byTitle ? letters : undefined}
          />
        </MainView>
        <SheetPresence>
          {browsing !== null && (
            <LibrarySheet
              filters={filters}
              genres={APERCU_GENRES}
              column={browsing}
              onGenre={(genre) => {
                setFilters({ ...filters, genre });
                close();
              }}
              onSort={(sort) => {
                setFilters({ ...filters, sort });
                close();
              }}
              onClose={close}
            />
          )}
        </SheetPresence>
      </View>
    </AccessibilityProvider>
  );
}

const titled = (key: string, type: 'movie' | 'show', title: string, year: number | null): PlexItem => ({
  ...movie(key, title),
  type,
  year,
  thumb: artwork('#5B6B8C', '#C28F7A', '#2A3550'),
});

const FILMS = ['Été indien', 'L’été de Clara', 'Étés en Drôme', 'Un été sans fin', 'Les Étés verts', 'Été 91', 'Étés'];
const SERIES = ['Les étés d’Anouk', 'Été indien', 'Été 84 à Vichy'];
const NEW_ARRIVALS = ['Les Tilleuls', 'Vent d’ouest', 'Le Grand Bassin', 'Minuit passé', 'Atlas des marées'];

const searchResults = () => ({
  movies: FILMS.map((title, index) => titled(`80${index}`, 'movie', title, 2010 + index)),
  shows: SERIES.map((title, index) => titled(`81${index}`, 'show', title, 2015 + index)),
  moreMovies: false,
  moreShows: false,
});

const searchState = (overrides: Partial<SearchState>): SearchState => {
  const base: SearchState = {
    status: 'idle',
    query: '',
    results: NO_RESULTS,
    pending: false,
    slow: false,
    error: null,
    announce: '',
  };
  const merged = { ...base, ...overrides };
  return { ...merged, announce: announceOf(merged) };
};

function Recherche({ name }: { name: ApercuName }) {
  const worst = name === 'recherche-pire';
  const results = worst ? searchWorst(() => artwork('#5B6B8C', '#C28F7A', '#2A3550')) : searchResults();
  const recent = NEW_ARRIVALS.map((title, index) => titled(`82${index}`, 'movie', title, 2020 + index));
  const states: Record<string, { value: string; token: string; recents: string[]; state: SearchState }> = {
    'recherche-vide': {
      value: '',
      token: 'A',
      recents: ['été indien', 'vent', 'minuit passé'],
      state: searchState({}),
    },
    'recherche-resultats': {
      value: 'ete',
      token: 'E',
      recents: [],
      state: searchState({ status: 'results', query: 'ete', results }),
    },
    'recherche-rafraichi': {
      value: 'etes',
      token: 'S',
      recents: [],
      state: searchState({ status: 'results', query: 'etes', results, pending: true, slow: true }),
    },
    'recherche-attente': {
      value: 'ete',
      token: 'E',
      recents: [],
      state: searchState({ status: 'loading', query: 'ete', pending: true, slow: true }),
    },
    'recherche-aucun': {
      value: 'zqxw',
      token: 'W',
      recents: [],
      state: searchState({ status: 'none', query: 'zqxw' }),
    },
    'recherche-erreur': {
      value: 'ete',
      token: 'E',
      recents: [],
      state: searchState({ status: 'error', query: 'ete', error: 'timeout' }),
    },
    'recherche-filtre': {
      value: 'ete',
      token: 'E',
      recents: [],
      state: searchState({
        status: 'results',
        query: 'ete',
        results: {
          ...results,
          movies: results.movies.map((film, index) => ({ ...film, viewCount: index % 2 })),
          shows: results.shows.map((serie, index) => ({
            ...serie,
            leafCount: 10,
            viewedLeafCount: index % 2 === 0 ? 10 : 3,
          })),
        },
      }),
    },
    'recherche-pire': {
      value: 'ete',
      token: 'E',
      recents: [],
      state: searchState({ status: 'results', query: 'ete', results }),
    },
  };
  const { value, token, recents, state } = states[name];
  return (
    <AccessibilityProvider system={system(false)}>
      <MainView tab="search" onTab={noop} onSignOut={noop} onSettings={noop}>
        <SearchView
          value={value}
          onChange={noop}
          search={state}
          recents={recents}
          recent={recent}
          serverName="Maison"
          onPickRecent={noop}
          onClearHistory={noop}
          onOpen={noop}
          onRetry={noop}
          watched={name === 'recherche-filtre' ? 'unwatched' : 'all'}
          onWatched={noop}
          defaultToken={token}
        />
      </MainView>
    </AccessibilityProvider>
  );
}

function Pistes({ worst }: { worst: boolean }) {
  const tracks = worst ? filmReelWorst() : filmReel();
  return (
    <View style={styles.fonds} testID="apercu-pistes">
      <Backdrop path={backdropArt()} />
      <TracksSheet
        tracks={tracks}
        audioId={tracks.audioId}
        subtitleId={null}
        onAudio={noop}
        onSubtitle={noop}
        onClose={noop}
        restartHint
      />
    </View>
  );
}

export default function Apercu({ name }: { name: ApercuName }) {
  if (name.startsWith('lecteur')) {
    return <LecteurPreview name={name as LecteurApercu} frame={artwork('#4A5B80', '#8A6A78', '#2A3550')} />;
  }
  if (name === 'pistes' || name === 'pistes-pire') return <Pistes worst={name === 'pistes-pire'} />;
  if (name.startsWith('grille')) return <Grille name={name} />;
  if (name === 'accueil' || name === 'accueil-contraste') return <Accueil contrast={name === 'accueil-contraste'} />;
  if (name.startsWith('recherche')) return <Recherche name={name} />;
  if (name === 'reglages') {
    return (
      <SettingsView
        onBack={noop}
        onSignOut={noop}
        serverName="Salon"
        update={{ status: 'available', latest: '9.9.9', installable: true, select: noop }}
      />
    );
  }
  if (name === 'fiche' || name === 'fiche-pire') return <Fiche worst={name === 'fiche-pire'} />;
  if (name === 'fiche-episode' || name === 'fiche-episode-pire') {
    return <FicheEpisode worst={name === 'fiche-episode-pire'} />;
  }
  if (name === 'fiche-serie' || name === 'fiche-serie-pire') return <FicheSerie worst={name === 'fiche-serie-pire'} />;
  if (name === 'fonds' || name === 'fonds-pire') return <Fonds worst={name === 'fonds-pire'} />;
  return (
    <View style={styles.screen} testID="apercu-etats">
      <Text style={styles.title}>États du focus</Text>
      <View style={styles.row}>
        <Slot label="Repos" focused={false}>
          <MediaCard item={episode('1')} variant="resume" onSelect={noop} />
        </Slot>
        <Slot label="Focus : 1,10, ombre, reflet" focused>
          <MediaCard item={episode('2')} variant="resume" onSelect={noop} />
        </Slot>
        <Slot label="Contraste renforcé : anneau" focused contrast>
          <MediaCard item={episode('3')} variant="resume" onSelect={noop} />
        </Slot>
      </View>
      <View style={styles.row}>
        <Slot label="Repos" focused={false}>
          <MediaCard item={movie('4', 'Sept lunes')} variant="poster" onSelect={noop} />
        </Slot>
        <Slot label="Focus" focused>
          <MediaCard item={movie('5', 'Sept lunes')} variant="poster" onSelect={noop} />
        </Slot>
        <View style={styles.column}>
          <Slot label="Repos sur fond uni" focused={false}>
            <FocusablePressable text="Réessayer" onSelect={noop} />
          </Slot>
          <Slot label="Repos sur image" focused={false}>
            <View style={styles.panel}>
              <Image source={{ uri: artwork('#4A5B80', '#8A6A78', '#2A3550') }} style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, gradientStyle('heroSide')]} />
              <FocusablePressable text="Depuis le début" surface="image" onSelect={noop} />
            </View>
          </Slot>
          <Slot label="Focus : 1,05" focused>
            <FocusablePressable text="Reprendre à 41:12" onSelect={noop} />
          </Slot>
          <Slot label="Onglets et pastilles" focused={false}>
            <View style={styles.tabs}>
              <ChoiceButton variant="tab" text="Séries" selected onSelect={noop} />
              <ChoiceButton variant="chip" text="Saison 2" selected={false} onSelect={noop} />
              <ChoiceButton variant="chip" text="Saison 3" selected={false} onSelect={noop} />
            </View>
          </Slot>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: ux(layout.content.x),
    paddingTop: ux(layout.content.y),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    gap: ux(space.xxl),
    marginTop: ux(space.lg),
  },
  panel: {
    width: ux(BUTTON_PANEL_WIDTH),
    height: ux(BUTTON_PANEL_HEIGHT),
    borderRadius: ux(radius.xl),
    overflow: 'hidden',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: ux(space.lg),
  },
  column: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flex: 1,
    gap: ux(space.lg),
    alignContent: 'flex-start',
  },
  tabs: {
    flexDirection: 'row',
    gap: ux(space.xs),
  },
  fonds: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  fondsText: {
    paddingHorizontal: ux(layout.content.x),
    paddingTop: ux(layout.content.y * 2),
  },
  over: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  heroTitle: {
    ...textStyle('hero'),
    color: colors.text,
  },
  fondsMaterial: {
    position: 'absolute',
    left: ux(layout.content.x),
    right: ux(layout.content.x),
    bottom: ux(MATERIAL_BOTTOM),
    height: ux(MATERIAL_HEIGHT),
    paddingHorizontal: ux(space.xl),
    justifyContent: 'center',
    gap: ux(space.sm),
  },
  materialRow: {
    flexDirection: 'row',
    gap: ux(space.lg),
  },
  materialLabel: {
    ...textStyle('meta'),
    color: colors.textMuted,
    width: ux(space.xxl * 3),
  },
  materialText: {
    ...textStyle('body'),
    color: colors.text,
  },
  slot: {
    gap: ux(space.sm),
  },
  slotLabel: {
    ...textStyle('meta'),
    color: colors.textSubtle,
  },
});

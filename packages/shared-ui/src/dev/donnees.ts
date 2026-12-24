import { Platform } from 'react-native';
import type { PlexItem, PlexSearchResults } from '@lucarne/plex';
import { copy, HelloCopy } from '../copy';

export type Dataset = 'demo' | 'pire';
export const DATASETS: readonly Dataset[] = ['demo', 'pire'];

export const helloWorst: HelloCopy = {
  title: 'C’est relié. Serveur : NAS-Synology-DS920plus-salon-famille-Lefebvre',
  body:
    'Sur ton téléphone, ouvre plex.tv/link et tape ce code : 7K2P. Ou scanne le QR code. ' +
    'Le code se renouvelle tout seul. Vérifie que l’ordinateur qui fait tourner Plex est allumé ' +
    'et branché au même réseau.',
  start: 'Demander à Plex de le convertir',
};

interface WebLocation {
  search: string;
  pathname: string;
  assign(url: string): void;
}
const webLocation = (): WebLocation | undefined =>
  __DEV__ && Platform.OS === 'web' ? (globalThis as { location?: WebLocation }).location : undefined;

export function currentDataset(): Dataset {
  const match = /[?&]donnees=([^&]*)/.exec(webLocation()?.search ?? '');
  return match?.[1] === 'pire' ? 'pire' : 'demo';
}

export function selectDataset(dataset: Dataset): void {
  const location = webLocation();
  location?.assign(`${location.pathname}?donnees=${dataset}`);
}

export function helloCopy(dataset: Dataset = currentDataset()): HelloCopy {
  return dataset === 'pire' ? helloWorst : copy.hello;
}

const searchItem = (
  key: string,
  type: 'movie' | 'show',
  title: string,
  year: number | null,
  thumb: string | null,
): PlexItem => ({
  ratingKey: key,
  type,
  title,
  year,
  summary: '',
  duration: null,
  viewOffset: null,
  viewCount: 0,
  thumb,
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
  media: [],
});

export const SEARCH_LONG_TITLE =
  'Les Chroniques extraordinaires et méconnues de la Gardienne du Phare de l’Île des Brumes';

export const searchWorst = (thumb: (key: string) => string | null): PlexSearchResults => ({
  movies: [
    searchItem('9001', 'movie', SEARCH_LONG_TITLE, 2014, thumb('9001')),
    searchItem('9002', 'movie', 'Sans année ni vignette', null, null),
    searchItem('9003', 'movie', '千と千尋の神隠し', 2001, thumb('9003')),
    searchItem('9004', 'movie', 'M', 1931, thumb('9004')),
    searchItem('9005', 'movie', 'Été indien', 2018, thumb('9005')),
  ],
  shows: [
    searchItem('9101', 'show', 'Été indien', 2020, thumb('9101')),
    searchItem('9102', 'show', 'Привет, мир', null, null),
  ],
  moreMovies: false,
  moreShows: false,
});

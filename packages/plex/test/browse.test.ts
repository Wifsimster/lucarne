import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPlexServerApi,
  indexLetter,
  letterAt,
  letterStarts,
  libraryQuery,
  parseGenres,
  parseLetters,
  showLevel,
  type FetchInit,
  type FetchLike,
  type PlexDevice,
  type PlexItem,
} from '../src/index.ts';

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.1.0',
  platform: 'Vega',
  platformVersion: '1.2',
  device: 'Fire TV',
  deviceName: 'lucarne',
};
const TARGET = { uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400/', token: 'jeton-serveur-nas-factice' };
const FILMS = { key: '1', title: 'Films', kind: 'movie' } as const;
const SERIES = { key: '2', title: 'Séries', kind: 'show' } as const;

const LETTERS = {
  MediaContainer: {
    Directory: [
      { key: '%23', title: '#', size: 3 },
      { key: 'A', title: 'A', size: 4 },
      { key: 'É', title: 'É', size: '2' },
      { key: 'E', title: 'E', size: 1 },
      { key: 'M', title: 'M', size: 5 },
    ],
  },
};

const GENRES = {
  MediaContainer: {
    Directory: [
      { key: '12', title: 'Aventure', type: 'genre' },
      { key: 34, title: 'Adventure' },
      { title: 'Sans clé' },
    ],
  },
};

function apiFor(respond: (url: string) => unknown) {
  const calls: string[] = [];
  const fetch: FetchLike = async (url: string, _init: FetchInit = {}) => {
    calls.push(url.replace(TARGET.uri, '/'));
    const body = respond(url);
    return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body };
  };
  return { api: createPlexServerApi({ fetch, device, clientId: 'client-1', target: TARGET }), calls };
}

describe('lettre d’index d’un titre', () => {
  it('plie les accents et les ligatures, et range chiffres et signes sous #', () => {
    assert.deepEqual(['Été', 'œuvre', 'Ærø', 'zénith', '1917', '…et après', '', '  Loin'].map(indexLetter), [
      'E',
      'O',
      'A',
      'Z',
      '#',
      '#',
      null,
      'L',
    ]);
  });
});

describe('début de chaque lettre', () => {
  it('cumule les tailles, réunit É et E, met # en tête', () => {
    assert.deepEqual(letterStarts(parseLetters(LETTERS), 15), [
      { letter: '#', index: 0 },
      { letter: 'A', index: 3 },
      { letter: 'E', index: 7 },
      { letter: 'M', index: 10 },
    ]);
  });

  it('range par lettre une réponse en désordre', () => {
    const letters = [
      { title: 'M', size: 2 },
      { title: 'B', size: 1 },
    ];
    assert.deepEqual(letterStarts(letters, 3), [
      { letter: 'B', index: 0 },
      { letter: 'M', index: 1 },
    ]);
  });

  it('ne rend rien quand la somme ne vaut pas le total de la liste', () => {
    assert.deepEqual(letterStarts(parseLetters(LETTERS), 14), []);
    assert.deepEqual(letterStarts([], 14), []);
  });

  it('compte les titres d’un autre alphabet après Z, sans leur donner de lettre', () => {
    const letters = [
      { title: 'Я', size: 2 },
      { title: '東', size: 1 },
      { title: 'Z', size: 1 },
      { title: '#', size: 1 },
    ];
    assert.deepEqual(letterStarts(letters, 5), [
      { letter: '#', index: 0 },
      { letter: 'Z', index: 1 },
    ]);
  });

  it('dit la lettre d’un rang', () => {
    const starts = letterStarts(parseLetters(LETTERS), 15);
    assert.deepEqual(
      [0, 2, 3, 9, 10, 14].map((index) => letterAt(starts, index)),
      ['#', '#', 'A', 'E', 'M', 'M'],
    );
    assert.equal(letterAt([], 3), null);
  });
});

describe('requêtes de parcours', () => {
  it('garde la requête d’origine sans genre ni tri', () => {
    assert.equal(libraryQuery('movie'), 'type=1&sort=titleSort:asc');
    assert.equal(libraryQuery('show', { sort: 'title' }), 'type=2&sort=titleSort:asc');
  });

  it('écrit le tri et réunit les genres par une virgule', () => {
    assert.equal(
      libraryQuery('movie', { unwatched: true, genres: ['12', '34'], sort: 'added' }),
      'type=1&sort=addedAt:desc&unwatched=1&genre=12,34',
    );
    assert.equal(libraryQuery('movie', { sort: 'released' }), 'type=1&sort=originallyAvailableAt:desc');
    assert.equal(libraryQuery('movie', { sort: 'rating' }), 'type=1&sort=audienceRating:desc');
  });

  it('demande les lettres avec les filtres de la liste, sans le tri', async () => {
    const { api, calls } = apiFor(() => LETTERS);
    const letters = await api.letters(FILMS, { audioLanguage: 'fr', genres: ['12'] });
    assert.deepEqual(calls, ['/library/sections/1/firstCharacter?type=1&audioLanguage=fr&genre=12']);
    assert.deepEqual(letters[2], { title: 'É', size: 2 });
  });

  it('lit les genres une seule fois par bibliothèque et écarte ceux sans clé', async () => {
    const { api, calls } = apiFor(() => GENRES);
    assert.deepEqual(await api.genres(FILMS), parseGenres(GENRES));
    assert.deepEqual(await api.genres(FILMS), [
      { key: '12', title: 'Aventure' },
      { key: '34', title: 'Adventure' },
    ]);
    await api.genres(SERIES);
    assert.deepEqual(calls, ['/library/sections/1/genre?type=1', '/library/sections/2/genre?type=2']);
  });

  it('un refus du serveur remonte à l’appelant', async () => {
    const { api } = apiFor(() => undefined);
    await assert.rejects(api.letters(FILMS));
    await assert.rejects(api.genres(FILMS));
  });
});

describe('série tirée d’une saison ou d’un épisode', () => {
  it('ne reprend pas les épisodes de la saison pour ceux de la série', () => {
    const season = {
      ratingKey: '201',
      type: 'season',
      title: 'Saison 1',
      parentRatingKey: '200',
      parentTitle: 'Les Tilleuls',
      leafCount: 8,
      viewedLeafCount: 8,
    } as unknown as PlexItem;
    const show = showLevel(season);
    assert.deepEqual([show.ratingKey, show.leafCount, show.viewedLeafCount], ['200', null, null]);
  });
});

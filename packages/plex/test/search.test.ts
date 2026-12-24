import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PlexHttpError,
  SEARCH_LIMIT,
  createPlexServerApi,
  foldText,
  normalizeQuery,
  parseSearchHubs,
} from '../src/index.ts';
import type { FetchInit, FetchLike, PlexDevice } from '../src/index.ts';
import { searchFixture } from './search-fixtures.ts';

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.1.0',
  platform: 'Vega',
  platformVersion: '1.2',
  device: 'Fire TV',
  deviceName: 'lucarne',
};

const TARGET = { uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400/', token: 'jeton-serveur-nas-factice' };

function api(respond: (url: string, init: FetchInit) => { status?: number; body?: unknown; text?: boolean } | Error) {
  const calls: { url: string; init: FetchInit }[] = [];
  const fetch: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const result = respond(url, init);
    if (result instanceof Error) throw result;
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (result.text) throw new SyntaxError('Unexpected token');
        return result.body;
      },
    };
  };
  return { calls, server: createPlexServerApi({ fetch, device, clientId: 'client-test', target: TARGET }) };
}

const movie = (n: number, title: string, extra: Record<string, unknown> = {}) => ({
  ratingKey: String(n),
  type: 'movie',
  title,
  year: 2000 + (n % 20),
  ...extra,
});

const wrap = (...hubs: unknown[]) => ({ MediaContainer: { Hub: hubs } });

describe('parseSearchHubs', () => {
  it('rend les films puis les séries', () => {
    const result = parseSearchHubs(searchFixture('filmsSeries'));
    assert.deepEqual(
      result.movies.map((i) => i.title),
      ['Été indien', 'Les Étés de Marie', 'Minuit à la gare'],
    );
    assert.deepEqual(
      result.shows.map((i) => i.ratingKey),
      ['401', '402'],
    );
    assert.equal(result.moreMovies, false);
    assert.equal(result.moreShows, false);
  });

  it('ignore les hubs episode, actor et genre', () => {
    const result = parseSearchHubs(
      wrap(
        { type: 'episode', Metadata: [{ ratingKey: '1', type: 'episode', title: 'E' }] },
        { type: 'actor', Metadata: [{ ratingKey: '2', type: 'person', title: 'A' }] },
        { type: 'genre', Metadata: [{ ratingKey: '3', type: 'movie', title: 'G' }] },
      ),
    );
    assert.deepEqual(result, { movies: [], shows: [], moreMovies: false, moreShows: false });
  });

  it('survit à un hub sans Metadata, à un conteneur vide et à un élément sans ratingKey', () => {
    const result = parseSearchHubs(
      wrap({ type: 'movie' }, { type: 'show', Metadata: [{ type: 'show', title: 'Sans clé' }, null, 'x'] }),
    );
    assert.deepEqual(result.movies, []);
    assert.deepEqual(result.shows, []);
    assert.deepEqual(parseSearchHubs(searchFixture('empty')).movies, []);
  });

  it('filtre les éléments venus d’un acteur, garde originalTitle et section, lit more', () => {
    const result = parseSearchHubs(searchFixture('reasons'));
    assert.deepEqual(
      result.movies.map((i) => i.ratingKey),
      ['312', '313'],
    );
    assert.equal(result.moreMovies, true);
    assert.equal(result.moreShows, false);
    assert.deepEqual(
      result.shows.map((i) => i.ratingKey),
      ['411'],
    );
  });

  it('retire les doublons titre, année et type, mais pas deux types différents', () => {
    const result = parseSearchHubs(
      wrap(
        { type: 'movie', Metadata: [movie(1, 'Même titre', { year: 2020 }), movie(2, 'Même titre', { year: 2020 })] },
        { type: 'show', Metadata: [{ ratingKey: '3', type: 'show', title: 'Même titre', year: 2020 }] },
      ),
    );
    assert.equal(result.movies.length, 1);
    assert.equal(result.shows.length, 1);
  });

  it('retrouve le type par hubIdentifier quand type manque', () => {
    const result = parseSearchHubs(wrap({ hubIdentifier: 'movie', Metadata: [movie(5, 'X')] }));
    assert.equal(result.movies.length, 1);
  });

  it('coupe à 24 par type quand le serveur ignore limit', () => {
    const many = Array.from({ length: 200 }, (_, i) => movie(i + 1, `Film ${i}`));
    const shows = Array.from({ length: 200 }, (_, i) => ({
      ratingKey: String(1000 + i),
      type: 'show',
      title: `Série ${i}`,
    }));
    const result = parseSearchHubs(wrap({ type: 'movie', Metadata: many }, { type: 'show', Metadata: shows }));
    assert.equal(result.movies.length, SEARCH_LIMIT);
    assert.equal(result.shows.length, SEARCH_LIMIT);
    assert.equal(result.moreMovies, true);
    assert.equal(result.moreShows, true);
  });

  it('rejette une réponse sans MediaContainer', () => {
    assert.throws(() => parseSearchHubs({}));
  });
});

describe('PlexServerApi.search', () => {
  const urlFor = async (query: string) => {
    const { calls, server } = api(() => ({ body: searchFixture('empty') }));
    await server.search(query);
    return calls[0].url;
  };
  const base = 'https://192-0-2-10.aaaa1111.plex.direct:32400/hubs/search?query=';

  it('encode chaque saisie une seule fois', async () => {
    assert.equal(await urlFor('été'), `${base}%C3%A9t%C3%A9&limit=24`);
    assert.equal(await urlFor("l'été"), `${base}l'%C3%A9t%C3%A9&limit=24`);
    assert.equal(await urlFor('a&b'), `${base}a%26b&limit=24`);
    assert.equal(await urlFor('50%'), `${base}50%25&limit=24`);
    assert.equal(await urlFor('#1'), `${base}%231&limit=24`);
    assert.equal(await urlFor('+'), `${base}%2B&limit=24`);
    assert.equal(await urlFor(' ab'), `${base}%20ab&limit=24`);
    assert.equal(await urlFor('😀'), `${base}%F0%9F%98%80&limit=24`);
  });

  it('envoie le jeton dans les en-têtes, jamais dans l’URL', async () => {
    const { calls, server } = api(() => ({ body: searchFixture('filmsSeries') }));
    const result = await server.search('ete');
    assert.equal(calls[0].init.headers?.['X-Plex-Token'], TARGET.token);
    assert.equal(calls[0].init.headers?.Accept, 'application/json');
    assert.ok(!calls[0].url.includes(TARGET.token));
    assert.equal(result.movies.length, 3);
  });

  it('un 404 rend un résultat vide', async () => {
    const { server } = api(() => ({ status: 404 }));
    assert.deepEqual(await server.search('zqxw'), { movies: [], shows: [], moreMovies: false, moreShows: false });
  });

  it('500 et 401 lèvent PlexHttpError', async () => {
    for (const status of [500, 401]) {
      const { server } = api(() => ({ status }));
      await assert.rejects(
        () => server.search('ete'),
        (error: unknown) => error instanceof PlexHttpError && error.status === status,
      );
    }
  });

  it('garde AbortError tel quel et passe le signal', async () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    const { calls, server } = api(() => abort);
    const controller = new AbortController();
    await assert.rejects(
      () => server.search('ete', controller.signal),
      (error: unknown) => error === abort,
    );
    assert.equal(calls[0].init.signal, controller.signal);
  });

  it('un JSON invalide lève une erreur', async () => {
    const { server } = api(() => ({ text: true }));
    await assert.rejects(() => server.search('ete'), SyntaxError);
  });
});

describe('normalizeQuery et foldText', () => {
  it('normalise les espaces, la forme Unicode et la longueur', () => {
    assert.equal(normalizeQuery('  Été   Indien '), 'Été Indien');
    assert.equal(normalizeQuery('été'), 'été');
    assert.equal(normalizeQuery('a'.repeat(61)), 'a'.repeat(60));
    assert.equal(normalizeQuery(''), '');
    assert.equal(normalizeQuery('   '), '');
    assert.equal(normalizeQuery(`${'a'.repeat(59)} b`), `${'a'.repeat(59)}`);
  });

  it('replie accents, ligatures et apostrophes', () => {
    assert.equal(foldText('Œuvre Étés ïç'), 'oeuvre etes ic');
    assert.equal(foldText('L’été'), "l'ete");
    assert.equal(foldText('ÉTÉ'), foldText('ete'));
  });
});

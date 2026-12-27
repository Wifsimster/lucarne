import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  PlexHttpError,
  createPlexClient,
  createPlexServerApi,
  parseItems,
  parseLibraries,
  parseMetadata,
  libraryQuery,
  parsePage,
  photoUrl,
  refreshSession,
  showLevel,
  streamsOf,
} from '../src/index.ts';
import { VF_AUDIO_LANGUAGE } from '../src/index.ts';
import type { FetchInit, FetchLike, PlexDevice, PlexLibrary, PlexSession } from '../src/index.ts';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.1.0',
  platform: 'Vega',
  platformVersion: '1.2',
  device: 'Fire TV',
  deviceName: 'lucarne',
};

const TARGET = { uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400/', token: 'jeton-serveur-nas-factice' };

interface Call {
  url: string;
  init: FetchInit;
}

function fakeFetch(respond: (url: string) => { status?: number; body?: unknown } | Error) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const result = respond(url);
    if (result instanceof Error) throw result;
    const status = result.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => result.body };
  };
  return { fetch, calls };
}

describe('analyse des réponses Plex', () => {
  it('ne garde que les bibliothèques de films et de séries', () => {
    assert.deepEqual(parseLibraries(fixture('library-sections')), [
      { key: '1', title: 'Films', kind: 'movie' },
      { key: '2', title: 'Séries', kind: 'show' },
    ]);
  });

  it('lit les éléments d’un hub et ignore les types hors périmètre', () => {
    const items = parseItems(fixture('hub-continue-watching'));
    assert.deepEqual(
      items.map((i) => [i.ratingKey, i.type]),
      [
        ['101', 'movie'],
        ['212', 'episode'],
        ['102', 'movie'],
      ],
    );
    assert.equal(items[0].viewOffset, 2472000);
    assert.equal(items[1].grandparentTitle, 'Les Tilleuls');
    assert.equal(items[1].parentIndex, 2);
    assert.equal(items[1].index, 4);
  });

  it('lit grandparentArt, null quand il manque', () => {
    const base = { ratingKey: '7', type: 'episode', title: 'Un' };
    assert.equal(
      parseItems({ MediaContainer: { Metadata: [{ ...base, grandparentArt: '/a/1' }] } })[0].grandparentArt,
      '/a/1',
    );
    assert.equal(parseItems({ MediaContainer: { Metadata: [base] } })[0].grandparentArt, null);
  });

  it('lit aussi des éléments posés directement dans le conteneur', () => {
    assert.equal(parseItems(fixture('hub-on-deck')).length, 2);
  });

  it('remonte les pistes de la Part dans l’ordre, avec langue, forcé et sélection', () => {
    const movie = parseMetadata(fixture('metadata-movie'));
    assert.ok(movie);
    const streams = streamsOf(movie);
    assert.deepEqual(
      streams.map((s) => [s.streamType, s.languageTag, s.forced, s.selected]),
      [
        [1, undefined, undefined, false],
        [2, 'fr', undefined, true],
        [2, 'en', undefined, false],
        [3, 'fr', true, false],
        [3, 'fr', undefined, false],
        [3, 'en', undefined, false],
      ],
    );
    assert.equal(movie.media[0].videoResolution, '4k');
    assert.equal(movie.media[0].parts[0].key, '/library/parts/2001/1700000001/file.mkv');
  });

  it('remonte le premier genre et la classification, sans les inventer', () => {
    const movie = parseMetadata(fixture('metadata-movie'));
    assert.equal(movie?.genre, 'Drame');
    assert.equal(movie?.contentRating, 'fr/Tous publics');
    const bare = parseMetadata(fixture('metadata-original-version'));
    assert.equal(bare?.genre, null);
    assert.equal(bare?.contentRating, null);
  });

  it('garde languageCode quand languageTag manque', () => {
    const movie = parseMetadata(fixture('metadata-original-version'));
    assert.ok(movie);
    const [audio, subtitle] = streamsOf(movie).filter((s) => s.streamType > 1);
    assert.equal(audio.languageTag, undefined);
    assert.equal(audio.languageCode, 'eng');
    assert.equal(subtitle.forced, 0);
  });

  it('lit une page de bibliothèque avec son total', () => {
    const page = parsePage(fixture('library-movies-page'), 60);
    assert.equal(page.total, 128);
    assert.equal(page.offset, 60);
    assert.equal(page.items.length, 2);
  });

  it('lit le total d’une page demandée avec Size=0, sans élément', () => {
    const page = parsePage({ MediaContainer: { size: 0, totalSize: 1234, offset: 0 } }, 0);
    assert.equal(page.total, 1234);
    assert.equal(page.items.length, 0);
  });

  it('préfère totalSize à size, et retombe sur size puis sur les éléments', () => {
    const item = { ratingKey: '1', type: 'movie', title: 'A' };
    assert.equal(parsePage({ MediaContainer: { size: 1, totalSize: 40, Metadata: [item] } }, 0).total, 40);
    assert.equal(parsePage({ MediaContainer: { size: 3, Metadata: [item] } }, 0).total, 3);
    assert.equal(parsePage({ MediaContainer: { Metadata: [item] } }, 0).total, 1);
  });

  it('lit titleSort quand Plex le donne', () => {
    const page = parsePage(
      {
        MediaContainer: {
          Metadata: [{ ratingKey: '1', type: 'movie', title: 'Le Grand Pré', titleSort: 'Grand Pré' }],
        },
      },
      0,
    );
    assert.equal(page.items[0].titleSort, 'Grand Pré');
    assert.equal(parseItems(fixture('library-movies-page'))[0].titleSort, null);
  });

  it('ramène un épisode et une saison à leur série, sans doublon', () => {
    const items = parseItems(fixture('recently-added'));
    const shows = items.map(showLevel);
    assert.deepEqual(
      shows.map((i) => [i.ratingKey, i.type, i.title]),
      [
        ['103', 'movie', 'Le Grand Pré'],
        ['220', 'show', 'Les Marmottes'],
        ['220', 'show', 'Les Marmottes'],
        ['200', 'show', 'Les Tilleuls'],
        ['104', 'movie', 'L’Orage de juin'],
      ],
    );
    assert.equal(shows[1].thumb, '/library/metadata/220/thumb/1700000004');
    assert.equal(shows[3].thumb, '/library/metadata/200/thumb/1700000002');
  });

  it('refuse une réponse sans MediaContainer', () => {
    assert.throws(() => parseItems({ error: 'x' }));
    assert.throws(() => parseLibraries([]));
  });
});

describe('images', () => {
  it('passe par /photo/:/transcode à la taille demandée, arrondie au pas de 16', () => {
    const url = photoUrl(TARGET, '/library/metadata/101/thumb/1700000001', 181, 270);
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://192-0-2-10.aaaa1111.plex.direct:32400');
    assert.equal(parsed.pathname, '/photo/:/transcode');
    assert.equal(parsed.searchParams.get('width'), '192');
    assert.equal(parsed.searchParams.get('height'), '272');
    assert.equal(parsed.searchParams.get('url'), '/library/metadata/101/thumb/1700000001');
    assert.equal(parsed.searchParams.get('X-Plex-Token'), TARGET.token);
  });

  it('encode le chemin de l’image et ne descend jamais sous le pas minimal', () => {
    const url = photoUrl(TARGET, '/library/metadata/1/thumb/1?a=b&c=d', 1, 1);
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('url'), '/library/metadata/1/thumb/1?a=b&c=d');
    assert.equal(parsed.searchParams.get('width'), '16');
  });

  it('n’ajoute aucune option quand on n’en demande pas', () => {
    const url = photoUrl(TARGET, '/library/metadata/1/art/1', 1280, 720);
    for (const name of ['blur', 'saturation', 'opacity', 'background']) {
      assert.ok(!new URL(url).searchParams.has(name), name);
    }
  });

  it('envoie blur, saturation, opacity et background à Plex', () => {
    const url = photoUrl(TARGET, '/library/metadata/1/art/1', 320, 180, {
      blur: 12,
      saturation: 80,
      opacity: 60,
      background: '#0D1017',
    });
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('blur'), '12');
    assert.equal(parsed.searchParams.get('saturation'), '80');
    assert.equal(parsed.searchParams.get('opacity'), '60');
    assert.equal(parsed.searchParams.get('background'), '0d1017');
    assert.equal(parsed.searchParams.get('url'), '/library/metadata/1/art/1');
    assert.equal(parsed.searchParams.get('X-Plex-Token'), TARGET.token);
  });

  it('borne les pourcentages, ignore un flou nul et une couleur invalide', () => {
    const parsed = new URL(
      photoUrl(TARGET, '/a', 16, 16, { blur: 0, saturation: 250, opacity: -5, background: 'rouge' }),
    );
    assert.ok(!parsed.searchParams.has('blur'));
    assert.equal(parsed.searchParams.get('saturation'), '100');
    assert.equal(parsed.searchParams.get('opacity'), '0');
    assert.ok(!parsed.searchParams.has('background'));
  });
});

describe('API du serveur', () => {
  const api = (respond: (url: string) => { status?: number; body?: unknown } | Error) => {
    const { fetch, calls } = fakeFetch(respond);
    return { api: createPlexServerApi({ fetch, device, clientId: 'client-1', target: TARGET }), calls };
  };

  it('envoie le jeton dans l’en-tête X-Plex-Token et jamais dans l’adresse', async () => {
    const { api: server, calls } = api(() => ({ body: fixture('library-sections') }));
    await server.libraries();
    assert.equal(calls[0].url, 'https://192-0-2-10.aaaa1111.plex.direct:32400/library/sections');
    assert.equal(calls[0].init.headers?.['X-Plex-Token'], TARGET.token);
    assert.equal(calls[0].init.headers?.Accept, 'application/json');
    assert.ok(!calls[0].url.includes(TARGET.token));
  });

  it('demande les trois rangées de l’accueil', async () => {
    const { api: server, calls } = api((url) => ({
      body: url.endsWith('/hubs/continueWatching')
        ? fixture('hub-continue-watching')
        : url.endsWith('/hubs/home/onDeck')
          ? fixture('hub-on-deck')
          : fixture('recently-added'),
    }));
    const [resume, deck, recent] = await Promise.all([
      server.continueWatching(),
      server.onDeck(),
      server.recentlyAdded(),
    ]);
    assert.deepEqual(calls.map((c) => c.url.replace(/^https:\/\/[^/]+/, '')).sort(), [
      '/hubs/continueWatching',
      '/hubs/home/onDeck',
      '/library/recentlyAdded',
    ]);
    assert.equal(resume.length, 3);
    assert.equal(deck.length, 2);
    assert.deepEqual(
      recent.map((i) => i.ratingKey),
      ['103', '220', '200', '104'],
    );
    assert.equal(calls[0].init.headers?.['X-Plex-Container-Start'], '0');
    assert.equal(calls[0].init.headers?.['X-Plex-Container-Size'], '30');
  });

  it('construit la requête de bibliothèque, avec ou sans filtre de langue audio', async () => {
    assert.equal(libraryQuery('movie'), 'type=1&sort=titleSort:asc');
    assert.equal(libraryQuery('show', {}), 'type=2&sort=titleSort:asc');
    assert.equal(
      libraryQuery('movie', { audioLanguage: VF_AUDIO_LANGUAGE }),
      'type=1&sort=titleSort:asc&audioLanguage=fr',
    );
    assert.equal(libraryQuery('movie', { audioLanguage: 'a&b' }), 'type=1&sort=titleSort:asc&audioLanguage=a%26b');
    assert.equal(libraryQuery('movie', { unwatched: true }), 'type=1&sort=titleSort:asc&unwatched=1');
    assert.equal(libraryQuery('show', { unwatched: false }), 'type=2&sort=titleSort:asc&unwatched=0');
    assert.equal(
      libraryQuery('movie', { audioLanguage: 'fr', unwatched: true }),
      'type=1&sort=titleSort:asc&audioLanguage=fr&unwatched=1',
    );
    const { api: server, calls } = api(() => ({ body: { MediaContainer: { size: 0, totalSize: 164, offset: 0 } } }));
    const movies: PlexLibrary = { key: '1', title: 'Films', kind: 'movie' };
    const page = await server.libraryPage(movies, 60, 60, { audioLanguage: 'fr' });
    assert.equal(page.total, 164);
    assert.ok(calls[0].url.endsWith('/library/sections/1/all?type=1&sort=titleSort:asc&audioLanguage=fr'));
    assert.equal(calls[0].init.headers?.['X-Plex-Container-Start'], '60');
  });

  it('pagine une bibliothèque par les en-têtes de conteneur, avec le type du genre', async () => {
    const { api: server, calls } = api(() => ({ body: fixture('library-movies-page') }));
    const movies: PlexLibrary = { key: '1', title: 'Films', kind: 'movie' };
    const shows: PlexLibrary = { key: '2', title: 'Séries', kind: 'show' };
    const page = await server.libraryPage(movies, 60, 30);
    await server.libraryPage(shows, 0);
    assert.equal(page.total, 128);
    assert.ok(calls[0].url.endsWith('/library/sections/1/all?type=1&sort=titleSort:asc'));
    assert.ok(calls[1].url.endsWith('/library/sections/2/all?type=2&sort=titleSort:asc'));
    assert.equal(calls[0].init.headers?.['X-Plex-Container-Start'], '60');
    assert.equal(calls[0].init.headers?.['X-Plex-Container-Size'], '30');
    assert.equal(calls[1].init.headers?.['X-Plex-Container-Size'], '60');
  });

  it('lit la fiche et les enfants d’un élément', async () => {
    const { api: server, calls } = api((url) => ({
      body: url.endsWith('/children') ? fixture('children-seasons') : fixture('metadata-movie'),
    }));
    assert.equal((await server.metadata('101'))?.title, 'La Lanterne du phare');
    assert.equal((await server.children('200')).length, 2);
    assert.ok(calls[0].url.endsWith('/library/metadata/101?includeMarkers=1&includeChapters=1'));
    assert.ok(calls[1].url.endsWith('/library/metadata/200/children'));
  });

  it('encode l’identifiant dans le chemin', async () => {
    const { api: server, calls } = api(() => ({ body: fixture('metadata-movie') }));
    await server.metadata('1/../../x');
    assert.ok(calls[0].url.endsWith('/library/metadata/1%2F..%2F..%2Fx?includeMarkers=1&includeChapters=1'));
  });

  it('remonte le code HTTP d’une réponse en erreur et l’échec réseau', async () => {
    const down = api(() => ({ status: 503 }));
    await assert.rejects(down.api.onDeck(), (error) => error instanceof PlexHttpError && error.status === 503);
    const offline = api(() => new TypeError('network'));
    await assert.rejects(offline.api.libraries(), TypeError);
  });

  it('met en cache les bibliothèques et dédoublonne les requêtes concurrentes', async () => {
    const { api: server, calls } = api(() => ({ body: fixture('library-sections') }));
    const [first, second] = await Promise.all([server.libraries(), server.libraries()]);
    const third = await server.libraries();
    assert.equal(calls.length, 1);
    assert.deepEqual(first, second);
    assert.deepEqual(first, third);
  });

  it('met en cache les fiches et les enfants, puis les invalide au choix de pistes et à l’arrêt', async () => {
    const { api: server, calls } = api((url) => ({
      body: url.endsWith('/children') ? fixture('children-seasons') : fixture('metadata-movie'),
    }));
    await server.metadata('101');
    await server.metadata('101');
    await server.children('200');
    await server.children('200');
    assert.equal(calls.length, 2);

    await server.selectStreams({ partId: 2001, audioStreamID: 2 });
    await server.metadata('101');
    assert.equal(calls.length, 4);

    await server.timeline({ ratingKey: '101', state: 'stopped', timeMs: 60000, durationMs: 3600000 });
    await server.metadata('101');
    await server.children('200');
    assert.equal(calls.length, 7);
  });

  it('marque un élément vu ou non vu, puis relit sa fiche et sa saison', async () => {
    const { api: server, calls } = api(() => ({ body: { MediaContainer: { Metadata: [] } } }));
    await server.children('200');
    await server.setWatched('101', true);
    await server.setWatched('101', false);
    await server.children('200');
    assert.deepEqual(
      calls.map((call) => [call.init.method ?? 'GET', call.url.split(':32400')[1]]),
      [
        ['GET', '/library/metadata/200/children'],
        ['PUT', '/:/scrobble?identifier=com.plexapp.plugins.library&key=101'],
        ['PUT', '/:/unscrobble?identifier=com.plexapp.plugins.library&key=101'],
        ['GET', '/library/metadata/200/children'],
      ],
    );
    assert.equal(calls[1].init.headers?.['X-Plex-Token'], TARGET.token);
  });

  it('un marquage refusé par le serveur est une erreur', async () => {
    const { api: server } = api(() => ({ status: 404 }));
    await assert.rejects(server.setWatched('101', true), PlexHttpError);
  });

  it('met en cache une sonde média réussie mais réessaie après un échec', async () => {
    let attempt = 0;
    const { api: server, calls } = api(() => {
      attempt += 1;
      return attempt === 1 ? { status: 503 } : { status: 206 };
    });
    const failed = await server.probeMedia('https://plex.example.test:32400/library/parts/1/file.mp4');
    assert.equal(failed.ok, false);
    const ok1 = await server.probeMedia('https://plex.example.test:32400/library/parts/1/file.mp4');
    const ok2 = await server.probeMedia('https://plex.example.test:32400/library/parts/1/file.mp4');
    assert.equal(ok1.ok, true);
    assert.equal(ok2.ok, true);
    assert.equal(calls.length, 2);
  });

  it('interrompt une requête qui dépasse le délai maximal', async () => {
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('annulé'))));
    const server = createPlexServerApi({
      fetch: hanging,
      device,
      clientId: 'client-1',
      target: TARGET,
      requestTimeoutMs: 15,
    });
    await assert.rejects(server.libraries(), /annulé/);
  });
});

describe('re-sondage de la session au lancement', () => {
  const session: PlexSession = {
    token: 'jeton-compte-factice',
    server: {
      id: 'serveur-nas',
      name: 'NAS',
      uri: 'https://198-51-100-7.bbbb2222.plex.direct:32400',
      accessToken: 'ancien-jeton-serveur',
    },
  };
  const stored = fixture('resources');
  const live = 'https://192-0-2-10.aaaa1111.plex.direct:32400';

  const clientFor = (respond: (url: string) => { status?: number; body?: unknown } | Error) => {
    const { fetch, calls } = fakeFetch(respond);
    return { client: createPlexClient({ fetch, device, clientId: 'client-1', probeTimeoutMs: 50 }), calls };
  };

  it('garde la session quand l’adresse enregistrée répond à /identity', async () => {
    const { client, calls } = clientFor(() => ({ body: {} }));
    const result = await refreshSession(client, session);
    assert.deepEqual(result, { kind: 'ok', session, changed: false });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${session.server.uri}/identity`);
    assert.equal(calls[0].init.headers?.['X-Plex-Token'], 'ancien-jeton-serveur');
  });

  it('retombe sur le choix de connexion quand l’adresse ne répond plus', async () => {
    const { client } = clientFor((url) => {
      if (url.includes('/api/v2/resources')) return { body: stored };
      if (url.startsWith(live)) return { body: {} };
      return new TypeError('injoignable');
    });
    const result = await refreshSession(client, session);
    assert.equal(result.kind, 'ok');
    assert.ok(result.kind === 'ok');
    assert.equal(result.changed, true);
    assert.equal(result.session.server.uri, live);
    assert.equal(result.session.server.accessToken, 'jeton-serveur-nas-factice');
    assert.equal(result.session.token, session.token);
  });

  it('reste injoignable quand aucune connexion ne répond', async () => {
    const { client } = clientFor((url) =>
      url.includes('/api/v2/resources') ? { body: stored } : new TypeError('injoignable'),
    );
    assert.deepEqual(await refreshSession(client, session), { kind: 'unreachable', session });
  });

  it('reste injoignable quand plex.tv ne répond pas, sans perdre la session', async () => {
    const { client } = clientFor(() => new TypeError('hors ligne'));
    assert.deepEqual(await refreshSession(client, session), { kind: 'unreachable', session });
  });

  it('rend la main quand plex.tv ne répond jamais et que le signal est interrompu', async () => {
    const hanging = ((url: string, init: { signal?: AbortSignal }) =>
      new Promise((_, reject) => {
        if (url.includes('/identity')) {
          reject(new TypeError('injoignable'));
          return;
        }
        init.signal?.addEventListener('abort', () => reject(new TypeError('interrompu')));
      })) as unknown as FetchLike;
    const client = createPlexClient({ fetch: hanging, device, clientId: 'client-1', probeTimeoutMs: 50 });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);
    assert.deepEqual(await refreshSession(client, session, controller.signal), { kind: 'unreachable', session });
  });

  it('reste injoignable quand le serveur a disparu du compte', async () => {
    const { client } = clientFor((url) =>
      url.includes('/api/v2/resources') ? { body: [] } : new TypeError('injoignable'),
    );
    assert.equal((await refreshSession(client, session)).kind, 'unreachable');
  });

  it('signale un jeton de compte refusé', async () => {
    const { client } = clientFor((url) =>
      url.includes('/api/v2/resources') ? { status: 401 } : new TypeError('injoignable'),
    );
    assert.deepEqual(await refreshSession(client, session), { kind: 'unauthorized' });
  });
});

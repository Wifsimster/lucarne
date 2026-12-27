import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activeMarker,
  createPlexServerApi,
  isLastCredits,
  parseChapters,
  parseItem,
  parseMarkers,
  reachesEnd,
  resolveNextEpisode,
} from '../src/index.ts';
import type { FetchInit, PlexDevice, PlexItem, PlexMarker, SiblingSource } from '../src/index.ts';

const intro: PlexMarker = { type: 'intro', startMs: 5000, endMs: 51000 };
const credits: PlexMarker = { type: 'credits', startMs: 2400000, endMs: 2500000 };

describe('lecture des marqueurs Plex', () => {
  it('garde intro et credits avec leurs décalages, triés par début', () => {
    const markers = parseMarkers([
      { id: 2, type: 'credits', startTimeOffset: 2400000, endTimeOffset: 2500000, final: true },
      { id: 1, type: 'intro', startTimeOffset: 5000, endTimeOffset: 51000 },
    ]);
    assert.deepEqual(markers, [intro, credits]);
  });

  it('ignore un autre type, un décalage manquant, une fin qui ne dépasse pas le début, un début négatif', () => {
    const markers = parseMarkers([
      { type: 'commercial', startTimeOffset: 1, endTimeOffset: 2 },
      { type: 'intro', startTimeOffset: 1000 },
      { type: 'intro', endTimeOffset: 1000 },
      { type: 'intro', startTimeOffset: 5000, endTimeOffset: 5000 },
      { type: 'intro', startTimeOffset: 6000, endTimeOffset: 5000 },
      { type: 'credits', startTimeOffset: -1, endTimeOffset: 5000 },
      { type: 'intro', startTimeOffset: '1000', endTimeOffset: '2000' },
      null,
      'intro',
      { type: 'intro', startTimeOffset: 0, endTimeOffset: 1 },
    ]);
    assert.deepEqual(markers, [{ type: 'intro', startMs: 0, endMs: 1 }]);
  });

  it('renvoie une liste vide sans Marker', () => {
    assert.deepEqual(parseMarkers(undefined), []);
    assert.deepEqual(parseMarkers({}), []);
  });

  it('les ajoute à l’élément', () => {
    const item = parseItem({
      ratingKey: '9',
      type: 'episode',
      title: 'A',
      Marker: [{ type: 'intro', startTimeOffset: 5000, endTimeOffset: 51000 }],
    });
    assert.deepEqual(item?.markers, [intro]);
    assert.deepEqual(parseItem({ ratingKey: '9', type: 'movie', title: 'A' })?.markers, []);
  });
});

describe('lecture des chapitres Plex', () => {
  it('garde le début et le titre, triés, sans doublon ni début absent ou négatif', () => {
    const raw = [
      { id: 2, index: 2, startTimeOffset: 300000, endTimeOffset: 600000, tag: 'La traque' },
      { id: 1, index: 1, startTimeOffset: 0, endTimeOffset: 300000 },
      { index: 3, startTimeOffset: 300000, tag: 'Doublon' },
      { index: 4, tag: 'Sans début' },
      { index: 5, startTimeOffset: -1 },
      null,
    ];
    const expected = [
      { startMs: 0, title: null },
      { startMs: 300000, title: 'La traque' },
    ];
    assert.deepEqual(parseChapters(raw), expected);
    assert.deepEqual(parseItem({ ratingKey: '9', type: 'movie', title: 'A', Chapter: raw })?.chapters, expected);
    assert.deepEqual(parseChapters(undefined), []);
  });
});

describe('fenêtre d’un marqueur', () => {
  it('actif de start inclus à end exclu', () => {
    assert.equal(activeMarker([intro], intro.startMs - 1), null);
    assert.equal(activeMarker([intro], intro.startMs), intro);
    assert.equal(activeMarker([intro], intro.endMs - 1), intro);
    assert.equal(activeMarker([intro], intro.endMs), null);
  });

  it('choisit le bon marqueur entre intro et credits, même non triés', () => {
    assert.equal(activeMarker([credits, intro], 10000), intro);
    assert.equal(activeMarker([credits, intro], 2450000), credits);
    assert.equal(activeMarker([credits, intro], 1000000), null);
  });

  it('revient après un saut en arrière dans la fenêtre', () => {
    assert.equal(activeMarker([intro], 60000), null);
    assert.equal(activeMarker([intro], 20000), intro);
  });

  it('sans marqueur ou avec une position invalide, rien', () => {
    assert.equal(activeMarker([], 1000), null);
    assert.equal(activeMarker(undefined, 1000), null);
    assert.equal(activeMarker([intro], Number.NaN), null);
  });

  it('deux fenêtres qui se recouvrent donnent la plus ancienne', () => {
    const early: PlexMarker = { type: 'credits', startMs: 100, endMs: 500 };
    const late: PlexMarker = { type: 'credits', startMs: 300, endMs: 900 };
    assert.equal(activeMarker([late, early], 350), early);
  });
});

describe('génériques de fin', () => {
  it('seul le dernier credits propose l’épisode suivant', () => {
    const first: PlexMarker = { type: 'credits', startMs: 100, endMs: 200 };
    const last: PlexMarker = { type: 'credits', startMs: 300, endMs: 400 };
    assert.equal(isLastCredits([first, last], first), false);
    assert.equal(isLastCredits([first, last], last), true);
    assert.equal(isLastCredits([credits], credits), true);
    assert.equal(isLastCredits([intro], intro), false);
  });

  it('reconnaît une fin à moins d’une seconde de la durée', () => {
    assert.equal(reachesEnd({ type: 'credits', startMs: 0, endMs: 9500 }, 10000), true);
    assert.equal(reachesEnd({ type: 'credits', startMs: 0, endMs: 9000 }, 10000), true);
    assert.equal(reachesEnd({ type: 'credits', startMs: 0, endMs: 8999 }, 10000), false);
    assert.equal(reachesEnd({ type: 'credits', startMs: 0, endMs: 9500 }, 0), false);
  });
});

const ep = (ratingKey: string, index: number | null, parent = 'S1', parentIndex: number | null = 1): PlexItem =>
  ({
    ratingKey,
    type: 'episode',
    title: ratingKey,
    index,
    parentIndex,
    parentRatingKey: parent,
    grandparentRatingKey: 'SHOW',
    media: [],
  }) as unknown as PlexItem;

const season = (ratingKey: string, index: number | null): PlexItem =>
  ({ ratingKey, type: 'season', title: ratingKey, index, media: [] }) as unknown as PlexItem;

function tree(children: Record<string, PlexItem[]>): SiblingSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async children(ratingKey) {
      calls.push(ratingKey);
      return children[ratingKey] ?? [];
    },
  };
}

describe('épisode suivant', () => {
  const layout = {
    S1: [ep('e3', 3), ep('e1', 1), ep('e2', 2)],
    SHOW: [season('S0', 0), season('S2', 2), season('S1', 1), season('S3', 3)],
    S2: [ep('f2', 2, 'S2', 2), ep('f1', 1, 'S2', 2)],
    S3: [],
  };

  it('prend le suivant dans la saison, sans lire la série', async () => {
    const source = tree(layout);
    assert.equal((await resolveNextEpisode(source, ep('e1', 1)))?.ratingKey, 'e2');
    assert.deepEqual(source.calls, ['S1']);
  });

  it('saute un trou de numérotation', async () => {
    const source = tree({ S1: [ep('a', 1), ep('c', 4)] });
    assert.equal((await resolveNextEpisode(source, ep('a', 1)))?.ratingKey, 'c');
  });

  it('passe au premier épisode de la saison suivante après le dernier', async () => {
    const source = tree(layout);
    assert.equal((await resolveNextEpisode(source, ep('e3', 3)))?.ratingKey, 'f1');
    assert.deepEqual(source.calls, ['S1', 'SHOW', 'S2']);
  });

  it('ignore les épisodes spéciaux (saison 0) comme saison suivante', async () => {
    const source = tree({
      S1: [ep('e1', 1)],
      SHOW: [season('S0', 0), season('S1', 1)],
      S0: [ep('sp', 1, 'S0', 0)],
    });
    assert.equal(await resolveNextEpisode(source, ep('e1', 1)), null);
  });

  it('donne null pour le dernier épisode de la dernière saison', async () => {
    const source = tree({ S1: [ep('e1', 1)], SHOW: [season('S1', 1)] });
    assert.equal(await resolveNextEpisode(source, ep('e1', 1)), null);
  });

  it('donne null quand la saison suivante est vide', async () => {
    const source = tree({ S1: [ep('e1', 1)], SHOW: [season('S1', 1), season('S2', 2)], S2: [] });
    assert.equal(await resolveNextEpisode(source, ep('e1', 1)), null);
  });

  it('essaie la saison d’après quand la suivante est vide', async () => {
    const source = tree({
      S1: [ep('e1', 1)],
      SHOW: [season('S1', 1), season('S2', 2), season('S3', 3)],
      S2: [],
      S3: [ep('g1', 1, 'S3', 3)],
    });
    assert.equal((await resolveNextEpisode(source, ep('e1', 1)))?.ratingKey, 'g1');
    assert.deepEqual(source.calls, ['S1', 'SHOW', 'S2', 'S3']);
  });

  it('saute un numéro de saison manquant (S1 puis S3)', async () => {
    const source = tree({
      S1: [ep('e1', 1)],
      SHOW: [season('S3', 3), season('S1', 1)],
      S3: [ep('h2', 2, 'S3', 3), ep('h1', 1, 'S3', 3)],
    });
    assert.equal((await resolveNextEpisode(source, ep('e1', 1)))?.ratingKey, 'h1');
  });

  it('donne null pour un film, sans appel au serveur', async () => {
    const source = tree(layout);
    const movie = { ...ep('m', null), type: 'movie' } as PlexItem;
    assert.equal(await resolveNextEpisode(source, movie), null);
    assert.equal(await resolveNextEpisode(source, ep('x', null)), null);
    assert.deepEqual(source.calls, []);
  });

  it('propage l’échec du serveur', async () => {
    const source: SiblingSource = {
      async children() {
        throw new Error('hors ligne');
      },
    };
    await assert.rejects(resolveNextEpisode(source, ep('e1', 1)), /hors ligne/);
  });
});

describe('API serveur', () => {
  const device: PlexDevice = {
    product: 'lucarne',
    version: '0.1.0',
    platform: 'Vega',
    platformVersion: '1.2',
    device: 'Fire TV',
    deviceName: 'lucarne',
  };

  const api = (urls: string[]) =>
    createPlexServerApi({
      device,
      clientId: 'client-factice',
      target: { uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400', token: 'jeton-serveur-nas-factice' },
      fetch: async (url: string, _init?: FetchInit) => {
        urls.push(url);
        const body = url.includes('/children')
          ? { MediaContainer: { Metadata: [{ ratingKey: 'n', type: 'episode', title: 'N', index: 2 }] } }
          : {
              MediaContainer: {
                Metadata: [
                  {
                    ratingKey: '1',
                    type: 'episode',
                    title: 'A',
                    Marker: [{ type: 'intro', startTimeOffset: 1000, endTimeOffset: 2000 }],
                  },
                ],
              },
            };
        return { ok: true, status: 200, json: async () => body };
      },
    });

  it('demande les marqueurs avec les métadonnées', async () => {
    const urls: string[] = [];
    const item = await api(urls).metadata('1');
    assert.ok(urls[0].endsWith('/library/metadata/1?includeMarkers=1&includeChapters=1'));
    assert.deepEqual(item?.markers, [{ type: 'intro', startMs: 1000, endMs: 2000 }]);
  });

  it('résout l’épisode suivant par les enfants de la saison, sans méthode détachée cassée', async () => {
    const urls: string[] = [];
    const { nextEpisode } = api(urls);
    const next = await nextEpisode(ep('1', 1, 'S1'));
    assert.equal(next?.ratingKey, 'n');
    assert.ok(urls[0].endsWith('/library/metadata/S1/children'));
  });
});

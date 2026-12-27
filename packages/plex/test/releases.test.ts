import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createPlexClient, localDay, nextRelease, showIdOf } from '../src/index.ts';
import type { FetchInit, PlexDevice } from '../src/index.ts';

const device: PlexDevice = {
  product: 'lucarne',
  version: '0.0.0',
  platform: 'Test',
  platformVersion: '1',
  device: 'Test',
  deviceName: 'Test',
};
const list = (Metadata: unknown[], totalSize = Metadata.length) => ({ MediaContainer: { totalSize, Metadata } });
const season = (index: number) => ({ ratingKey: `s${index}`, type: 'season', title: '', index });
const episode = (index: number, date?: string) => ({
  ratingKey: `e${index}`,
  type: 'episode',
  title: '',
  index,
  originallyAvailableAt: date,
});

describe('prochaine sortie', () => {
  const releases = [
    { season: 2, episode: 6, date: '2027-01-10' },
    { season: 2, episode: 5, date: '2027-01-03' },
    { season: 2, episode: 4, date: '2026-12-27' },
  ];

  it('prend la première date à venir après l’épisode', () => {
    assert.equal(nextRelease(releases, '2026-12-27', { season: 2, episode: 4 })?.episode, 5);
    assert.equal(nextRelease(releases, '2027-01-03', { season: 2, episode: 4 })?.episode, 5);
    assert.equal(nextRelease(releases, '2027-01-04', { season: 2, episode: 4 })?.episode, 6);
    assert.equal(nextRelease(releases, '2027-02-01', { season: 2, episode: 4 }), null);
  });

  it('pour une série, ignore l’épisode du jour', () => {
    assert.equal(nextRelease(releases, '2026-12-27', null)?.episode, 5);
  });

  it('ne lit que l’identifiant d’une série Plex, et le jour local', () => {
    assert.equal(showIdOf('plex://show/abc123'), 'abc123');
    assert.equal(showIdOf('plex://episode/abc123'), null);
    assert.equal(showIdOf('com.plexapp.agents.thetvdb://1234'), null);
    assert.equal(showIdOf(null), null);
    assert.equal(localDay(new Date(2027, 0, 3, 23, 59)), '2027-01-03');
  });

  it('lit les deux dernières saisons, hors spéciaux et sans date, une seule fois par heure', async () => {
    const calls: { url: string; init: FetchInit }[] = [];
    const bodies: Record<string, unknown> = {
      abc: list([season(0), season(1), season(2), season(3)]),
      s2: list([episode(8, '2026-10-01')]),
      s3: list([episode(1, '2027-01-03'), episode(2)]),
    };
    const client = createPlexClient({
      device,
      clientId: 'c',
      fetch: async (url, init) => {
        calls.push({ url, init: init ?? {} });
        const id = /metadata\/([^/]+)\/children/.exec(url)?.[1] ?? '';
        return { ok: true, status: 200, json: async () => bodies[id] };
      },
    });
    const expected = [
      { season: 3, episode: 1, date: '2027-01-03' },
      { season: 2, episode: 8, date: '2026-10-01' },
    ];
    assert.deepEqual(await client.releases('jeton', 'abc'), expected);
    assert.deepEqual(await client.releases('jeton', 'abc'), expected);
    assert.equal(calls.length, 3);
    assert.ok(calls.every((call) => call.url.startsWith('https://metadata.provider.plex.tv/library/metadata/')));
    assert.ok(calls.every((call) => !call.url.includes('jeton')));
    assert.equal(calls[0].init.headers?.['X-Plex-Token'], 'jeton');
  });

  it('saison de plus de 100 épisodes : lit la dernière page', async () => {
    const urls: string[] = [];
    const client = createPlexClient({
      device,
      clientId: 'c',
      fetch: async (url) => {
        urls.push(url);
        const last = url.includes('Container-Start=50&');
        const body = url.includes('/abc/')
          ? list([season(1)])
          : list([last ? episode(150, '2027-01-03') : episode(1, '2020-01-01')], 150);
        return { ok: true, status: 200, json: async () => body };
      },
    });
    assert.deepEqual(await client.releases('jeton', 'abc'), [{ season: 1, episode: 150, date: '2027-01-03' }]);
    assert.equal(urls.length, 3);
  });
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  PinAbortedError,
  PinExpiredError,
  PlexHttpError,
  clearSession,
  createPlexClient,
  generateClientId,
  loadClientId,
  loadSession,
  parseResources,
  rankConnections,
  saveSession,
  selectConnection,
  serversOf,
  waitForToken,
} from '../src/index.ts';
import type { FetchInit, FetchLike, KeyValueStorage, PlexDevice, PlexPin, PlexSession } from '../src/index.ts';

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

interface Call {
  url: string;
  init: FetchInit;
}

function fakeFetch(respond: (url: string, init: FetchInit) => { status?: number; body?: unknown } | Error) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const result = respond(url, init);
    if (result instanceof Error) throw result;
    const status = result.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => result.body };
  };
  return { fetch, calls };
}

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
}

const createdPin = fixture('pin-created') as PlexPin;
const resources = parseResources(fixture('resources'));
const nas = serversOf(resources)[0];

describe('en-têtes et PIN', () => {
  it('crée un PIN par POST sur plex.tv avec les en-têtes du client', async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 201, body: fixture('pin-created') }));
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });

    const pin = await client.createPin();

    assert.deepEqual(pin, { id: 42, code: 'AB12', authToken: null, expiresIn: 900 });
    assert.equal(calls[0].url, 'https://plex.tv/api/v2/pins');
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(calls[0].init.headers, {
      Accept: 'application/json',
      'X-Plex-Product': 'lucarne',
      'X-Plex-Version': '0.1.0',
      'X-Plex-Client-Identifier': 'client-1',
      'X-Plex-Platform': 'Vega',
      'X-Plex-Platform-Version': '1.2',
      'X-Plex-Device': 'Fire TV',
      'X-Plex-Device-Name': 'lucarne',
    });
  });

  it('interroge le PIN par son identifiant et son code', async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: fixture('pin-linked') }));
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });

    const pin = await client.checkPin(createdPin);

    assert.equal(pin.authToken, 'jeton-compte-factice');
    assert.equal(calls[0].url, 'https://plex.tv/api/v2/pins/42?code=AB12');
    assert.equal(calls[0].init.method, 'GET');
  });

  it('refuse une réponse de PIN inattendue', async () => {
    const { fetch } = fakeFetch(() => ({ body: { error: 'x' } }));
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });
    await assert.rejects(client.createPin());
  });

  it('remonte le code HTTP d’une réponse en erreur', async () => {
    const { fetch } = fakeFetch(() => ({ status: 401 }));
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });
    await assert.rejects(client.resources('t'), (error) => error instanceof PlexHttpError && error.isUnauthorized);
  });
});

describe('attente du jeton', () => {
  const clock = () => {
    let time = 1_000_000;
    return { now: () => time, sleep: async (ms: number) => void (time += ms) };
  };
  const pinOf = (authToken: string | null, expiresIn = 900): PlexPin => ({ ...createdPin, authToken, expiresIn });

  it('rend le jeton dès que le PIN est validé', async () => {
    const answers = [pinOf(null), pinOf(null), pinOf('jeton-compte-factice')];
    const checkPin = async () => answers.shift() as PlexPin;
    const token = await waitForToken({ checkPin }, createdPin, { intervalMs: 1000, ...clock() });
    assert.equal(token, 'jeton-compte-factice');
    assert.equal(answers.length, 0);
  });

  it('expire quand le délai du PIN est passé sans jeton', async () => {
    let polls = 0;
    const checkPin = async () => {
      polls += 1;
      return pinOf(null);
    };
    await assert.rejects(
      waitForToken({ checkPin }, pinOf(null, 5), { intervalMs: 1000, ...clock() }),
      (error) => error instanceof PinExpiredError,
    );
    assert.equal(polls, 5);
  });

  it('expire quand plex.tv ne connaît plus le PIN (404)', async () => {
    const checkPin = async () => {
      throw new PlexHttpError(404);
    };
    await assert.rejects(waitForToken({ checkPin }, createdPin, clock()), (error) => error instanceof PinExpiredError);
  });

  it('remonte les autres erreurs HTTP', async () => {
    const checkPin = async () => {
      throw new PlexHttpError(429);
    };
    await assert.rejects(
      waitForToken({ checkPin }, createdPin, clock()),
      (error) => error instanceof PlexHttpError && error.status === 429,
    );
  });

  it('continue après une coupure réseau', async () => {
    let polls = 0;
    const checkPin = async () => {
      polls += 1;
      if (polls < 3) throw new TypeError('réseau coupé');
      return pinOf('jeton-compte-factice');
    };
    assert.equal(await waitForToken({ checkPin }, createdPin, clock()), 'jeton-compte-factice');
    assert.equal(polls, 3);
  });

  it('s’arrête quand on l’interrompt', async () => {
    const controller = new AbortController();
    const checkPin = async () => {
      controller.abort();
      return pinOf(null);
    };
    await assert.rejects(
      waitForToken({ checkPin }, createdPin, { signal: controller.signal, ...clock() }),
      (error) => error instanceof PinAbortedError,
    );
  });
});

describe('serveurs et connexions', () => {
  it('lit les ressources avec les paramètres HTTPS et relais, jeton en en-tête', async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: fixture('resources') }));
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });

    const servers = await client.servers('jeton-compte-factice');

    assert.equal(calls[0].url, 'https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1');
    assert.equal(calls[0].init.headers?.['X-Plex-Token'], 'jeton-compte-factice');
    assert.deepEqual(
      servers.map((server) => [server.id, server.name, server.owned]),
      [
        ['serveur-nas', 'NAS', true],
        ['serveur-partage', 'Chez des amis', false],
      ],
    );
  });

  it('ne garde que les serveurs parmi les ressources', () => {
    assert.equal(resources.length, 3);
    assert.equal(serversOf(resources).length, 2);
  });

  it('classe le réseau local d’abord, le relais en dernier, et écarte le clair', () => {
    const ranked = rankConnections(nas.connections);
    assert.deepEqual(
      ranked.map((c) => c.uri),
      [
        'https://192-0-2-10.aaaa1111.plex.direct:32400',
        'https://198-51-100-7.aaaa1111.plex.direct:32400',
        'https://203-0-113-9.aaaa1111.plex.direct:8443',
      ],
    );
  });

  it('écarte les doublons', () => {
    const [local] = rankConnections(nas.connections);
    assert.equal(rankConnections([local, local, local]).length, 1);
  });

  it('choisit la meilleure connexion qui répond', async () => {
    const local = nas.connections[1];
    const chosen = await selectConnection(nas.connections, async (c) => c !== local);
    assert.equal(chosen?.uri, 'https://198-51-100-7.aaaa1111.plex.direct:32400');
  });

  it('préfère le réseau local même quand internet répond le premier', async () => {
    const chosen = await selectConnection(nas.connections, async (c) => {
      if (c.local) await new Promise((resolve) => setTimeout(resolve, 30));
      return true;
    });
    assert.equal(chosen?.local, true);
  });

  it('prend la connexion la plus rapide du même rang sans attendre une adresse muette', async () => {
    const deadLocal = {
      protocol: 'https',
      address: '172.17.0.1',
      port: 32400,
      uri: 'https://172-17-0-1.aaaa1111.plex.direct:32400',
      local: true,
      relay: false,
    };
    const fastLocal = {
      protocol: 'https',
      address: '192.0.2.10',
      port: 32400,
      uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400',
      local: true,
      relay: false,
    };
    const remote = {
      protocol: 'https',
      address: '198.51.100.7',
      port: 32400,
      uri: 'https://198-51-100-7.aaaa1111.plex.direct:32400',
      local: false,
      relay: false,
    };
    let abortedDead = false;
    const chosen = await selectConnection([deadLocal, fastLocal, remote], (c, signal) => {
      if (c.uri === deadLocal.uri) {
        signal.addEventListener('abort', () => (abortedDead = true));
        return new Promise(() => undefined);
      }
      return Promise.resolve(true);
    });
    assert.equal(chosen?.uri, fastLocal.uri);
    assert.equal(abortedDead, true);
  });

  it('rend null quand rien ne répond, et traite une erreur de sonde comme un échec', async () => {
    assert.equal(await selectConnection(nas.connections, async () => false), null);
    const failing = async () => {
      throw new Error('boum');
    };
    assert.equal(await selectConnection(nas.connections, failing), null);
  });

  it('interrompt les sondes restantes une fois le choix fait', async () => {
    let aborted = false;
    await selectConnection(nas.connections, (c, signal) => {
      if (!c.local) {
        signal.addEventListener('abort', () => (aborted = true));
        return new Promise(() => undefined);
      }
      return Promise.resolve(true);
    });
    assert.equal(aborted, true);
  });

  it('teste chaque connexion par /identity avec le jeton du serveur', async () => {
    const { fetch, calls } = fakeFetch((url) =>
      url.startsWith('https://192-0-2-10') ? { body: {} } : { status: 503 },
    );
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });

    const chosen = await client.connect(nas, 'jeton-compte-factice');

    assert.equal(chosen?.uri, 'https://192-0-2-10.aaaa1111.plex.direct:32400');
    assert.equal(calls.length, 3);
    assert.ok(calls.every((call) => call.url.endsWith('/identity')));
    assert.ok(calls.every((call) => call.init.headers?.['X-Plex-Token'] === 'jeton-serveur-nas-factice'));
  });

  it('compte une connexion qui plante ou qui ne répond pas comme injoignable', async () => {
    const { fetch } = fakeFetch((url) => (url.includes('198-51-100-7') ? { status: 200 } : new TypeError('réseau')));
    const client = createPlexClient({ fetch, device, clientId: 'client-1', probeTimeoutMs: 20 });
    const chosen = await client.connect(nas, 'jeton-compte-factice');
    assert.equal(chosen?.uri, 'https://198-51-100-7.aaaa1111.plex.direct:32400');
  });

  it('abandonne une sonde qui dépasse son délai', async () => {
    const fetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('annulé'))));
    const client = createPlexClient({ fetch, device, clientId: 'client-1', probeTimeoutMs: 10 });
    assert.equal(await client.probe('https://exemple.invalid', 't'), false);
  });

  it('passe à la connexion distante même si la sonde locale ignore l’annulation', async () => {
    const fetch: FetchLike = (url) =>
      url.includes('198-51-100-7')
        ? Promise.resolve({ ok: true, status: 200, json: async () => ({}) })
        : new Promise(() => {});
    const client = createPlexClient({ fetch, device, clientId: 'client-1', probeTimeoutMs: 10 });
    const chosen = await client.connect(nas, 'jeton-compte-factice');
    assert.equal(chosen?.uri, 'https://198-51-100-7.aaaa1111.plex.direct:32400');
  });

  it('borne la recherche des serveurs même si fetch ignore l’annulation', async () => {
    let signal: AbortSignal | undefined;
    const fetch: FetchLike = (_url, init) => {
      signal = init?.signal;
      return new Promise(() => {});
    };
    const client = createPlexClient({ fetch, device, clientId: 'client-1', requestTimeoutMs: 10 });
    await assert.rejects(client.servers('jeton-compte-factice'), /Requête Plex interrompue/);
    assert.equal(signal?.aborted, true);
  });

  it('borne aussi la lecture du corps de la réponse des serveurs', async () => {
    const fetch: FetchLike = async () => ({
      ok: true,
      status: 200,
      json: () => new Promise(() => {}),
    });
    const client = createPlexClient({ fetch, device, clientId: 'client-1', requestTimeoutMs: 10 });
    await assert.rejects(client.servers('jeton-compte-factice'), /Requête Plex interrompue/);
  });

  it('interrompt la recherche même si fetch ne répond pas au signal', async () => {
    const fetch: FetchLike = () => new Promise(() => {});
    const client = createPlexClient({ fetch, device, clientId: 'client-1' });
    const controller = new AbortController();
    const pending = client.servers('jeton-compte-factice', controller.signal);
    controller.abort();
    await assert.rejects(pending, /Requête Plex interrompue/);
  });
});

describe('identifiant du client et session', () => {
  it('génère l’identifiant une seule fois et le réutilise', async () => {
    const storage = memoryStorage();
    let generated = 0;
    const generate = () => `id-${(generated += 1)}`;

    const first = await loadClientId(storage, generate);
    const second = await loadClientId(storage, generate);

    assert.equal(first, 'id-1');
    assert.equal(second, 'id-1');
    assert.equal(generated, 1);
  });

  it('génère un identifiant au format UUID v4', () => {
    assert.match(generateClientId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  const session: PlexSession = {
    token: 'jeton-compte-factice',
    server: {
      id: 'serveur-nas',
      name: 'NAS',
      uri: 'https://192-0-2-10.aaaa1111.plex.direct:32400',
      accessToken: 'jeton-serveur-nas-factice',
    },
  };

  it('conserve la session, la relit et l’efface', async () => {
    const storage = memoryStorage();
    assert.equal(await loadSession(storage), null);
    await saveSession(storage, session);
    assert.deepEqual(await loadSession(storage), session);
    await clearSession(storage);
    assert.equal(await loadSession(storage), null);
    assert.equal(storage.data.size, 0);
  });

  it('écarte une session illisible ou incomplète', async () => {
    for (const raw of ['pas du json', '{"token":"x"}', '{"token":"x","server":{"id":"a"}}', 'null', '[]']) {
      const storage = memoryStorage({ 'lucarne.plex.session': raw });
      assert.equal(await loadSession(storage), null);
      assert.equal(storage.data.size, 0);
    }
  });
});

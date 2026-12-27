import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  QUALITY_LADDER,
  QUALITY_STABLE_UP_S,
  QUALITY_START_RUNG,
  chooseConnection,
  connectionKind,
  createQualityController,
  parseSession,
  refreshSession,
  upgradeConnection,
} from '../src/index.ts';
import type { PlexClient, PlexConnection, PlexServer, PlexSession } from '../src/index.ts';

describe('échelle de qualité', () => {
  it('descend du plus haut au plus bas débit, avec des résolutions décroissantes', () => {
    const rates = QUALITY_LADDER.map((step) => step.maxVideoBitrateKbps);
    assert.deepEqual(
      rates,
      [...rates].sort((a, b) => b - a),
    );
    assert.ok(rates[0] !== undefined && rates[0] < 20000);
  });

  it('part du palier prévu pour la clé', () => {
    const controller = createQualityController();
    assert.equal(controller.rung(), QUALITY_START_RUNG);
    assert.equal(controller.current(), QUALITY_LADDER[QUALITY_START_RUNG]);
  });

  it('descend d’un palier par demande et s’arrête au dernier', () => {
    const controller = createQualityController();
    const seen: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const step = controller.stepDown();
      if (step) seen.push(step.maxVideoBitrateKbps);
    }
    assert.deepEqual(seen, [1000]);
    assert.equal(controller.stepDown(), null);
    assert.equal(controller.current(), QUALITY_LADDER[3]);
  });

  it('ne remonte qu’après une lecture stable, et jamais vers un palier qui a échoué deux fois', () => {
    const controller = createQualityController(QUALITY_LADDER, 0);
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S * 2), false);
    controller.stepDown();
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S - 1), false);
    assert.equal(controller.rung(), 1);
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S), true);
    assert.equal(controller.rung(), 0);
    controller.stepDown();
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S), false);
    assert.equal(controller.rung(), 1);
  });

  it('ne remonte pas au-dessus du plafond donné', () => {
    const controller = createQualityController(QUALITY_LADDER, 3);
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S, 1000), false);
    assert.equal(controller.rung(), 3);
    controller.adopt(QUALITY_LADDER[3] as never);
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S, 2000), true);
    assert.equal(controller.rung(), 2);
    assert.equal(controller.noteStable(QUALITY_STABLE_UP_S, 1500), false);
  });

  it('choisit pour un fichier le premier palier sous 80 % de son débit, sans remonter au-dessus du palier courant', () => {
    const controller = createQualityController(QUALITY_LADDER, 0);
    assert.equal(controller.forFile(2400)?.maxVideoBitrateKbps, 1000);
    assert.equal(controller.forFile(6000)?.maxVideoBitrateKbps, 4000);
    assert.equal(controller.forFile(null), QUALITY_LADDER[0]);
    assert.equal(controller.forFile(500), QUALITY_LADDER[3]);
    const low = createQualityController(QUALITY_LADDER, 3);
    assert.equal(low.forFile(20000), QUALITY_LADDER[3]);
  });
});

const connection = (uri: string, local: boolean, relay: boolean): PlexConnection => ({
  protocol: 'https',
  address: uri,
  port: 32400,
  uri,
  local,
  relay,
});
const LOCAL = connection('https://local.example:32400', true, false);
const REMOTE = connection('https://remote.example:32400', false, false);
const RELAY = connection('https://relay.example:443', false, true);

describe('choix de la connexion', () => {
  it('nomme le genre de connexion', () => {
    assert.deepEqual([LOCAL, REMOTE, RELAY].map(connectionKind), ['local', 'remote', 'relay']);
  });

  it('mesure le délai de la connexion choisie', async () => {
    const clock = [100, 140];
    const choice = await chooseConnection(
      [RELAY, REMOTE, LOCAL],
      async () => true,
      undefined,
      () => clock.shift() ?? 140,
    );
    assert.equal(choice?.kind, 'local');
    assert.equal(choice?.latencyMs, 40);
  });

  it('ne retient pas le relais quand le réseau direct répond à la seconde tentative', async () => {
    const tries = new Map<string, number>();
    const choice = await chooseConnection(
      [LOCAL, REMOTE, RELAY],
      async (c) => {
        const n = (tries.get(c.uri) ?? 0) + 1;
        tries.set(c.uri, n);
        if (c.relay) return true;
        return n > 1;
      },
      undefined,
      Date.now,
      1,
    );
    assert.equal(choice?.kind, 'local');
  });

  it('garde le relais quand rien d’autre ne répond, ni à la seconde tentative', async () => {
    const choice = await chooseConnection([LOCAL, REMOTE, RELAY], async (c) => c.relay, undefined, Date.now, 1);
    assert.equal(choice?.kind, 'relay');
  });

  it('ne réessaie pas quand il n’y a que le relais', async () => {
    let calls = 0;
    const choice = await chooseConnection(
      [RELAY],
      async () => {
        calls += 1;
        return true;
      },
      undefined,
      Date.now,
      1,
    );
    assert.equal(choice?.kind, 'relay');
    assert.equal(calls, 1);
  });
});

const server: PlexServer = {
  id: 'srv',
  name: 'NAS',
  owned: true,
  accessToken: 'tok-serveur',
  connections: [LOCAL, REMOTE, RELAY],
};

const session = (uri: string, kind?: 'local' | 'remote' | 'relay'): PlexSession => ({
  token: 'tok',
  server: { id: 'srv', name: 'NAS', uri, accessToken: 'tok-serveur', ...(kind ? { connection: kind } : {}) },
});

function clientAnswering(open: (uri: string) => boolean): PlexClient {
  const probe = async (uri: string) => open(uri);
  const choose: PlexClient['choose'] = (s, _token, signal) =>
    chooseConnection(s.connections, (c) => probe(c.uri), signal, Date.now, 1);
  return {
    createPin: async () => {
      throw new Error('inutile');
    },
    checkPin: async () => {
      throw new Error('inutile');
    },
    resources: async () => [],
    servers: async () => [server],
    probe,
    choose,
    connect: async (s, t, signal) => (await choose(s, t, signal))?.connection ?? null,
    releases: async () => [],
  };
}

describe('session et connexion', () => {
  it('garde le genre de connexion dans la session et ignore une valeur inconnue', () => {
    const raw = JSON.stringify(session(RELAY.uri, 'relay'));
    assert.equal(parseSession(raw)?.server.connection, 'relay');
    const odd = JSON.stringify({ ...session(RELAY.uri), server: { ...session(RELAY.uri).server, connection: 'x' } });
    assert.equal(parseSession(odd)?.server.connection, undefined);
    assert.equal(parseSession(JSON.stringify(session(RELAY.uri)))?.server.connection, undefined);
  });

  it('quitte le relais quand une connexion directe répond', async () => {
    const client = clientAnswering(() => true);
    const next = await upgradeConnection(client, session(RELAY.uri, 'relay'));
    assert.equal(next?.server.uri, LOCAL.uri);
    assert.equal(next?.server.connection, 'local');
  });

  it('traite une session sans genre connu comme à vérifier, et note le genre sans changer l’adresse', async () => {
    const client = clientAnswering((uri) => uri === RELAY.uri);
    const next = await upgradeConnection(client, session(RELAY.uri));
    assert.equal(next?.server.uri, RELAY.uri);
    assert.equal(next?.server.connection, 'relay');
  });

  it('ne fait rien pour une session locale, ni quand rien ne change, ni quand rien ne répond', async () => {
    const client = clientAnswering(() => true);
    assert.equal(await upgradeConnection(client, session(LOCAL.uri, 'local')), null);
    assert.equal(
      await upgradeConnection(
        clientAnswering((u) => u === RELAY.uri),
        session(RELAY.uri, 'relay'),
      ),
      null,
    );
    assert.equal(
      await upgradeConnection(
        clientAnswering(() => false),
        session(RELAY.uri, 'relay'),
      ),
      null,
    );
  });

  it('refreshSession note le genre quand il reconnecte', async () => {
    const client = clientAnswering((uri) => uri === REMOTE.uri || uri === RELAY.uri);
    const result = await refreshSession(client, session('https://gone.example:1', 'local'));
    assert.equal(result.kind, 'ok');
    if (result.kind === 'ok') {
      assert.equal(result.changed, true);
      assert.equal(result.session.server.connection, 'remote');
    }
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.setTimeout(15000);

const PIN = { id: 42, code: 'AB12', expiresIn: 900, authToken: null };
const LINKED = { ...PIN, authToken: 'jeton-compte-factice' };

const connection = (host: string, local: boolean) => ({
  protocol: 'https',
  address: '192.0.2.10',
  port: 32400,
  uri: `https://${host}.plex.direct:32400`,
  local,
  relay: false,
});

const nas = {
  name: 'NAS',
  clientIdentifier: 'serveur-nas',
  provides: 'server',
  owned: true,
  accessToken: 'jeton-serveur-nas-factice',
  connections: [connection('nas-local', true), connection('nas-distant', false)],
};
const amis = {
  name: 'Chez des amis',
  clientIdentifier: 'serveur-partage',
  provides: 'server',
  owned: false,
  accessToken: 'jeton-serveur-partage-factice',
  connections: [connection('amis', false)],
};

interface Scenario {
  resources: unknown[];
  reachable: (url: string) => boolean;
  unlinkedPolls: number;
}

function installFetch(scenario: Scenario) {
  let polls = 0;
  const calls: { url: string; method: string; headers: Record<string, string> }[] = [];
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, headers: (init?.headers ?? {}) as Record<string, string> });
    const reply = (status: number, body: unknown = {}) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    if (url === 'https://plex.tv/api/v2/pins' && method === 'POST') return reply(201, PIN);
    if (url.startsWith('https://plex.tv/api/v2/pins/42')) {
      polls += 1;
      return reply(200, polls > scenario.unlinkedPolls ? LINKED : PIN);
    }
    if (url.startsWith('https://plex.tv/api/v2/resources')) return reply(200, scenario.resources);
    if (url.endsWith('/identity')) return reply(scenario.reachable(url) ? 200 : 503);
    return reply(404);
  }) as jest.Mock;
  return calls;
}

const activate = (name: string) =>
  fireEvent(screen.getByRole('button', { name }), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });

const select = (name: string) => {
  const focused = screen.getByRole('button', { name }).props.accessibilityState?.selected;
  activate(name);
  if (!focused) activate(name);
};

const storedSession = async () => JSON.parse((await AsyncStorage.getItem('lucarne.plex.session')) ?? 'null');

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('connexion à Plex, de bout en bout', () => {
  it('Commencer affiche le code et le QR code, puis relie l’unique serveur et ouvre l’accueil vide', async () => {
    const calls = installFetch({ resources: [nas], reachable: (url) => url.includes('nas-distant'), unlinkedPolls: 1 });
    render(<App />);

    await screen.findByTestId('hello-screen');
    select('Commencer');

    expect(await screen.findByTestId('connexion-code')).toHaveTextContent('AB12');
    expect(screen.getByRole('image', { name: 'QR code vers plex.tv/link' })).toBeTruthy();
    const pinCall = calls.find((call) => call.method === 'POST');
    expect(pinCall?.headers['X-Plex-Product']).toBe('lucarne');
    expect(pinCall?.headers['X-Plex-Client-Identifier']).toMatch(/^[0-9a-f-]{36}$/);

    expect(await screen.findByTestId('home-screen', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText(/Serveur :/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Se déconnecter' })).toBeTruthy();
    expect(await storedSession()).toEqual({
      token: 'jeton-compte-factice',
      server: {
        id: 'serveur-nas',
        name: 'NAS',
        uri: 'https://nas-distant.plex.direct:32400',
        accessToken: 'jeton-serveur-nas-factice',
        connection: 'remote',
      },
    });
  });

  it('propose le choix quand il y a plusieurs serveurs', async () => {
    installFetch({ resources: [nas, amis], reachable: () => true, unlinkedPolls: 0 });
    render(<App />);
    await screen.findByTestId('hello-screen');
    select('Commencer');

    expect(await screen.findByRole('header', { name: 'Choisis ton serveur' })).toBeTruthy();
    select('Chez des amis, Partagé avec toi');

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    expect(screen.queryByText(/Serveur :/)).toBeNull();
    expect((await storedSession()).server.name).toBe('Chez des amis');
    select('Réglages');
    expect(await screen.findByText('Serveur : Chez des amis')).toBeTruthy();
  });

  it('dit que le serveur ne répond pas, et réessaie', async () => {
    let up = false;
    installFetch({ resources: [nas], reachable: () => up, unlinkedPolls: 0 });
    render(<App />);
    await screen.findByTestId('hello-screen');
    select('Commencer');

    expect(await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' })).toBeTruthy();
    expect(await storedSession()).toBeNull();

    up = true;
    select('Réessayer');
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
  });

  it('dit quand le compte n’a aucun serveur', async () => {
    installFetch({
      resources: [{ ...nas, provides: 'player', connections: [] }],
      reachable: () => true,
      unlinkedPolls: 0,
    });
    render(<App />);
    await screen.findByTestId('hello-screen');
    select('Commencer');
    expect(await screen.findByRole('header', { name: 'Aucun serveur Plex sur ce compte' })).toBeTruthy();
  });

  it('dit quand plex.tv ne répond pas, et Annuler revient au hello', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('réseau coupé');
    }) as jest.Mock;
    render(<App />);
    await screen.findByTestId('hello-screen');
    select('Commencer');
    expect(await screen.findByRole('header', { name: 'Plex ne répond pas' })).toBeTruthy();
    select('Annuler');
    expect(await screen.findByTestId('hello-screen')).toBeTruthy();
  });

  it('garde la session au redémarrage, et Se déconnecter l’efface', async () => {
    installFetch({ resources: [nas], reachable: () => true, unlinkedPolls: 0 });
    const first = render(<App />);
    await screen.findByTestId('hello-screen');
    select('Commencer');
    await screen.findByTestId('home-screen');
    first.unmount();

    render(<App />);
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    expect(screen.queryByText(/Serveur :/)).toBeNull();

    select('Réglages');
    expect(await screen.findByText('Serveur : NAS')).toBeTruthy();
    select('Revenir');
    expect(await screen.findByTestId('home-screen')).toBeTruthy();

    select('Se déconnecter');
    expect(await screen.findByTestId('hello-screen')).toBeTruthy();
    await waitFor(async () => expect(await storedSession()).toBeNull());
    expect(await AsyncStorage.getItem('lucarne.plex.clientId')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('quitte le relais au lancement quand le réseau local répond, et le garde', async () => {
    const relayed = {
      ...nas,
      connections: [
        ...nas.connections,
        { ...connection('nas-relais', false), relay: true, uri: 'https://nas-relais.plex.direct:8443' },
      ],
    };
    installFetch({ resources: [relayed], reachable: () => true, unlinkedPolls: 0 });
    await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-1111-4111-8111-111111111111');
    await AsyncStorage.setItem(
      'lucarne.plex.session',
      JSON.stringify({
        token: 'jeton-compte-factice',
        server: {
          id: 'serveur-nas',
          name: 'NAS',
          uri: 'https://nas-relais.plex.direct:8443',
          accessToken: 'jeton-serveur-nas-factice',
          connection: 'relay',
        },
      }),
    );
    render(<App />);
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    await waitFor(async () => {
      const stored = await storedSession();
      expect(stored.server.uri).toBe('https://nas-local.plex.direct:32400');
      expect(stored.server.connection).toBe('local');
    });
  });

  it('ne cherche pas mieux quand la session est déjà sur le réseau local', async () => {
    const calls = installFetch({ resources: [nas], reachable: () => true, unlinkedPolls: 0 });
    await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-1111-4111-8111-111111111111');
    await AsyncStorage.setItem(
      'lucarne.plex.session',
      JSON.stringify({
        token: 'jeton-compte-factice',
        server: {
          id: 'serveur-nas',
          name: 'NAS',
          uri: 'https://nas-local.plex.direct:32400',
          accessToken: 'jeton-serveur-nas-factice',
          connection: 'local',
        },
      }),
    );
    render(<App />);
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    await act(async () => undefined);
    expect(calls.filter((call) => call.url.startsWith('https://plex.tv/api/v2/resources'))).toHaveLength(0);
  });

  it('garde le même identifiant de client d’un lancement à l’autre', async () => {
    const calls = installFetch({ resources: [nas], reachable: () => true, unlinkedPolls: 5 });
    const ids = new Set<string>();
    for (let launch = 0; launch < 2; launch += 1) {
      const view = render(<App />);
      await screen.findByTestId('hello-screen');
      select('Commencer');
      await screen.findByTestId('connexion-code');
      await act(async () => undefined);
      view.unmount();
    }
    calls.filter((call) => call.method === 'POST').forEach((call) => ids.add(call.headers['X-Plex-Client-Identifier']));
    expect(ids.size).toBe(1);
  });
});

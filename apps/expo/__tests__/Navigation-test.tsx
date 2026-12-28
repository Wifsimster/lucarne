import { readFileSync } from 'fs';
import { join } from 'path';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { Image, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SpatialNavigationRoot, SpatialNavigationScrollView } from 'react-tv-space-navigation';
import {
  AppNavigator,
  colors,
  configureRemoteControl,
  layout,
  PlexProvider,
  scaledPixels,
  typeScale,
} from '@lucarne/shared-ui';
import type { PlexItem } from '@lucarne/plex';
import { HOME_ROWS_OFFSET, HomeContentView, type HomeData } from '@lucarne/shared-ui/src/screens/HomeContent';
import { useLibrary } from '@lucarne/shared-ui/src/plex/useLibrary';
import { GRID_COLUMNS, wrapTarget } from '@lucarne/shared-ui/src/screens/LibraryContent';
import { Directions } from 'react-tv-space-navigation';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import { holdOk } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

configureRemoteControl();

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, '../../../packages/plex/test/fixtures', `${name}.json`), 'utf8'));

const LIVE = 'https://192-0-2-10.aaaa1111.plex.direct:32400';
const DEAD = 'https://198-51-100-7.bbbb2222.plex.direct:32400';
const SERVER_TOKEN = 'jeton-serveur-nas-factice';
const ACCOUNT_TOKEN = 'jeton-compte-factice';

const sessionAt = (uri: string) => ({
  token: ACCOUNT_TOKEN,
  server: { id: 'serveur-nas', name: 'NAS', uri, accessToken: SERVER_TOKEN, connection: 'local' },
});

const showsPage = {
  MediaContainer: {
    size: 1,
    totalSize: 1,
    Metadata: [
      {
        ratingKey: '200',
        type: 'show',
        title: 'Les Tilleuls',
        year: 2022,
        childCount: 2,
        thumb: '/library/metadata/200/thumb/1',
      },
    ],
  },
};

const episodeMetadata = {
  MediaContainer: {
    Metadata: [
      {
        ratingKey: '212',
        type: 'episode',
        title: 'Le retour des marées',
        summary: 'Les marées reviennent sur la Loire.',
        grandparentTitle: 'Les Tilleuls',
        grandparentRatingKey: '200',
        parentIndex: 2,
        index: 4,
        duration: 2700000,
        viewOffset: 780000,
        thumb: '/library/metadata/212/thumb/1700000002',
        Media: [
          {
            id: 1212,
            videoResolution: '720',
            Part: [
              {
                id: 2212,
                Stream: [
                  {
                    id: 1,
                    streamType: 2,
                    languageTag: 'fr',
                    language: 'Français',
                    displayTitle: 'Français (AAC Stereo)',
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
};

type Routes = Partial<Record<string, () => { status?: number; body?: unknown } | 'hang' | 'fail'>>;

interface Call {
  url: string;
  headers: Record<string, string>;
}

function installServer(overrides: Routes = {}, options: { liveOnly?: boolean } = {}) {
  const calls: Call[] = [];
  const routes: Routes = {
    '/identity': () => ({ body: {} }),
    '/library/sections': () => ({ body: fixture('library-sections') }),
    '/hubs/continueWatching': () => ({ body: fixture('hub-continue-watching') }),
    '/hubs/home/onDeck': () => ({ body: fixture('hub-on-deck') }),
    '/library/recentlyAdded': () => ({ body: fixture('recently-added') }),
    '/library/sections/1/all': () => ({ body: fixture('library-movies-page') }),
    '/library/sections/2/all': () => ({ body: showsPage }),
    '/library/metadata/101': () => ({ body: fixture('metadata-movie') }),
    '/library/metadata/104': () => ({ body: fixture('metadata-original-version') }),
    '/library/metadata/200': () => ({ body: fixture('metadata-show') }),
    '/library/metadata/200/children': () => ({ body: fixture('children-seasons') }),
    '/library/metadata/201/children': () => ({ body: fixture('children-episodes') }),
    '/library/metadata/212': () => ({ body: episodeMetadata }),
    ...overrides,
  };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const reply = (status: number, body: unknown = {}) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    if (url.startsWith('https://plex.tv/api/v2/resources')) {
      return reply(200, [
        {
          name: 'NAS',
          clientIdentifier: 'serveur-nas',
          provides: 'server',
          owned: true,
          accessToken: SERVER_TOKEN,
          connections: [
            { protocol: 'https', address: '192.0.2.10', port: 32400, uri: LIVE, local: true, relay: false },
          ],
        },
      ]);
    }
    if (options.liveOnly && url.startsWith(DEAD)) throw new TypeError('injoignable');
    const path = new URL(url).pathname;
    const missing: Routes[string] = () => ({ status: 404 });
    const route = routes[path] ?? (/^\/library\/metadata\/\d+$/.test(path) ? missing : undefined);
    const answer = route?.();
    if (answer === 'hang') return new Promise<Response>(() => undefined);
    if (answer === 'fail') throw new TypeError('réseau coupé');
    return answer ? reply(answer.status ?? 200, answer.body) : reply(404);
  }) as jest.Mock;
  return calls;
}

async function startWith(uri = LIVE) {
  await AsyncStorage.setItem('lucarne.plex.session', JSON.stringify(sessionAt(uri)));
  await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
  render(<AppNavigator />);
  await screen.findByTestId('home-screen', {}, { timeout: 4000 });
}

const press = async (key: SupportedKeys) => {
  await act(async () => RemoteControlManager.emitKeyDown(key));
};

const focusedCardIn = (testID: string) => within(screen.getByTestId(testID)).queryByTestId('focus-lift') !== null;

type TestNode = ReturnType<typeof screen.getByRole>;

const choiceFocused = (name: string): boolean => {
  const walk = (node: TestNode): boolean =>
    StyleSheet.flatten(node.props?.style)?.backgroundColor === colors.focusFill ||
    node.children.some((child: unknown) => typeof child !== 'string' && walk(child as TestNode));
  return walk(screen.getByRole('button', { name }));
};

const buttonFocused = (name: string) =>
  screen.getByRole('button', { name }).props.accessibilityState?.selected === true;

function shownStrings(): string[] {
  const out: string[] = [];
  const walk = (node: typeof screen.root | string) => {
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string') out.push(label);
    node.children.forEach(walk);
  };
  walk(screen.root);
  return out.filter((s) => s.trim() !== '');
}

const VOUVOIEMENT =
  /(?<![\p{L}\d_])(vous|votre|vos|êtes|pouvez|veuillez|ouvrez|saisissez|tapez|choisissez|vérifiez|scannez|appuyez|cliquez|sélectionnez|entrez|réessayez|connectez|patientez)(?![\p{L}\d_])/iu;
const ANGLAIS =
  /\b(play\w*|exit|back|start|stop|cancel|retry|settings|home|loading|error|close|next|previous|skip|resume|search|watch\w*|movies?|shows?|library|login|sign in|yes|done|enter|ok|live|trailers?)\b/i;

function expectMicroCopy() {
  const strings = shownStrings();
  expect(strings.length).toBeGreaterThan(0);
  for (const s of strings) {
    if (/^(English|Français) \(/.test(s) || s.startsWith('Audio :') || s.startsWith('Sous-titres :')) continue;
    expect(s).not.toMatch(VOUVOIEMENT);
    expect(s).not.toMatch(ANGLAIS);
    expect(s).not.toMatch(/!/);
  }
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('accueil', () => {
  it('montre les trois rangées, avec le focus sur la première carte de Reprendre', async () => {
    const calls = installServer();
    await startWith();
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'À suivre' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Ajoutés récemment' })).toBeTruthy();

    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^La Lanterne du phare, encore 1 h 19/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Les Tilleuls, S2 · É4 · encore 32 min/ })).toBeTruthy();
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(
      expect.arrayContaining(['/hubs/continueWatching', '/hubs/home/onDeck', '/library/recentlyAdded']),
    );
    expectMicroCopy();
  });

  it('demande chaque image à /photo/:/transcode, et ne met le jeton que dans l’en-tête des appels JSON', async () => {
    const calls = installServer();
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(screen.UNSAFE_getAllByType(Image).length).toBeGreaterThan(3));

    for (const image of screen.UNSAFE_getAllByType(Image)) {
      const uri = (image.props.source as { uri: string }).uri;
      if (!uri?.startsWith(LIVE)) continue;
      const parsed = new URL(uri);
      expect(parsed.pathname).toBe('/photo/:/transcode');
      expect(Number(parsed.searchParams.get('width'))).toBeGreaterThan(0);
      expect(Number(parsed.searchParams.get('height'))).toBeGreaterThan(0);
      expect(parsed.searchParams.get('url')).toMatch(/^\/library\/metadata\/\d+\/(thumb|art)\//);
      expect(parsed.searchParams.get('X-Plex-Token')).toBe(SERVER_TOKEN);
    }
    const jsonCalls = calls.filter((c) => c.url.startsWith(LIVE));
    expect(jsonCalls.length).toBeGreaterThan(3);
    for (const call of jsonCalls) {
      expect(call.url).not.toContain(SERVER_TOKEN);
      expect(call.headers['X-Plex-Token']).toBe(SERVER_TOKEN);
    }
  });

  it('affiche les pastilles de langue sur les cartes, décoratives pour le lecteur d’écran', async () => {
    installServer();
    await startWith();
    const card = await screen.findByTestId('row-resume-0');
    const badges = await within(card).findByTestId('language-badges', { includeHiddenElements: true });
    expect(within(badges).getByText('VF', { includeHiddenElements: true })).toHaveStyle({ color: colors.onAccent });
    expect(within(badges).getByText('VA', { includeHiddenElements: true })).toHaveStyle({ color: colors.text });
    expect(badges.props.accessibilityElementsHidden).toBe(true);
    expect(within(card).queryByText('VF')).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: /^La Lanterne du phare, encore 1 h 19, version française, version originale anglaise$/,
        }),
      ).toBeTruthy(),
    );
  });

  it('dit « Rien en cours » quand il n’y a rien à reprendre', async () => {
    installServer({
      '/hubs/continueWatching': () => ({ body: { MediaContainer: { size: 0 } } }),
      '/hubs/home/onDeck': () => ({ body: { MediaContainer: { size: 0 } } }),
    });
    await startWith();
    expect(await screen.findByText('Rien en cours. Choisis un film dans Films ou Séries.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'À suivre' })).toBeNull();
    await waitFor(() => expect(focusedCardIn('row-recent-0')).toBe(true));
    expectMicroCopy();
  });

  it('montre des cartes vides pendant le chargement, sans texte', async () => {
    installServer({ '/hubs/continueWatching': () => 'hang', '/hubs/home/onDeck': () => 'hang' });
    installServerHangingAll();
    await startWith();
    const loading = await screen.findByTestId('loading');
    expect(loading.props.accessibilityLabel).toBe('Chargement en cours');
    expect(within(loading).queryByText(/./)).toBeNull();
  });

  it('dit que le serveur ne répond pas, donne le focus à Réessayer, puis recharge', async () => {
    let up = false;
    const down = () => (up ? undefined : { status: 503 });
    const ok = (name: string) => () => (up ? { body: fixture(name) } : { status: 503 });
    const calls = installServer({
      '/identity': () => ({ status: up ? 200 : 503 }),
      '/hubs/continueWatching': ok('hub-continue-watching'),
      '/hubs/home/onDeck': ok('hub-on-deck'),
      '/library/recentlyAdded': ok('recently-added'),
    });
    expect(down()).toBeDefined();
    await startWith();
    expect(await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' })).toBeTruthy();
    expect(screen.getByText(/Vérifie que l’ordinateur/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Changer de serveur' })).toBeTruthy();
    expect(buttonFocused('Réessayer')).toBe(true);
    expectMicroCopy();

    up = true;
    const before = calls.length;
    await press(SupportedKeys.Enter);
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    expect(calls.length).toBeGreaterThan(before);
  });
});

function installServerHangingAll() {
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
    if (url.endsWith('/identity')) return ok({});
    return new Promise<Response>(() => undefined);
  }) as jest.Mock;
}

describe('onglets et bibliothèques', () => {
  const toTabs = async () => {
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
  };

  it('Films : grille des films, focus sur la première affiche, Retour revient à l’accueil', async () => {
    installServer();
    await startWith();
    await toTabs();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);

    expect(await screen.findByTestId('library-grid')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Le Grand Pré, 2026/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^L’Orage de juin, 2018/ })).toBeTruthy();
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Right);
    expect(focusedCardIn('library-card-1')).toBe(true);
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: /^L’Orage de juin, 2018, version originale anglaise, sous-titres français$/,
        }),
      ).toBeTruthy(),
    );
    expectMicroCopy();

    await press(SupportedKeys.Back);
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    expect(screen.queryByTestId('library-grid')).toBeNull();
  });

  it('bibliothèque vide', async () => {
    installServer({ '/library/sections/1/all': () => ({ body: { MediaContainer: { size: 0, totalSize: 0 } } }) });
    await startWith();
    await toTabs();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(
      await screen.findByText('Cette bibliothèque est vide. Les fichiers ajoutés dans Plex apparaîtront ici.'),
    ).toBeTruthy();
    expect(choiceFocused('Films')).toBe(true);
    expectMicroCopy();
  });

  const openEmptyFilms = async () => {
    installServer({ '/library/sections/1/all': () => ({ body: { MediaContainer: { size: 0, totalSize: 0 } } }) });
    await startWith();
    await toTabs();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByText('Cette bibliothèque est vide. Les fichiers ajoutés dans Plex apparaîtront ici.');
    await waitFor(() => expect(choiceFocused('Films')).toBe(true));
  };

  it('bibliothèque vide : Droite va à Séries, qu’Entrée sélectionne', async () => {
    await openEmptyFilms();
    await press(SupportedKeys.Right);
    expect(choiceFocused('Séries')).toBe(true);
    expect(choiceFocused('Films')).toBe(false);
    expect(await AsyncStorage.getItem('lucarne.plex.session')).not.toBeNull();
    await press(SupportedKeys.Enter);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Séries' }).props.accessibilityState.selected).toBe(true),
    );
    expect(await screen.findByTestId('library-grid')).toBeTruthy();
  });

  it('bibliothèque vide : Gauche va à Accueil et ne déconnecte pas', async () => {
    await openEmptyFilms();
    await press(SupportedKeys.Left);
    expect(choiceFocused('Accueil')).toBe(true);
    expect(screen.getByTestId('home-screen')).toBeTruthy();
    expect(await AsyncStorage.getItem('lucarne.plex.session')).not.toBeNull();
    await press(SupportedKeys.Right);
    expect(choiceFocused('Films')).toBe(true);
  });

  it('serveur sans bibliothèque de séries', async () => {
    installServer({
      '/library/sections': () => ({
        body: { MediaContainer: { Directory: [{ key: '1', type: 'movie', title: 'Films' }] } },
      }),
    });
    await startWith();
    await toTabs();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(await screen.findByText('Aucune bibliothèque de séries sur ce serveur.')).toBeTruthy();
    expect(choiceFocused('Séries')).toBe(true);
  });

  it('accueil entièrement vide : le focus est sur l’onglet Accueil', async () => {
    installServer({
      '/hubs/continueWatching': () => ({ body: { MediaContainer: { size: 0 } } }),
      '/hubs/home/onDeck': () => ({ body: { MediaContainer: { size: 0 } } }),
      '/library/recentlyAdded': () => ({ body: { MediaContainer: { size: 0 } } }),
    });
    await startWith();
    expect(await screen.findByText(/Rien en cours/)).toBeTruthy();
    await waitFor(() => expect(choiceFocused('Accueil')).toBe(true));
  });

  it('plex.tv muet : au bout de 8 secondes, le serveur ne répond pas et Réessayer a le focus', async () => {
    jest.useFakeTimers();
    try {
      global.fetch = jest.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/identity')) return Promise.reject(new TypeError('injoignable'));
        return new Promise<Response>(() => undefined);
      }) as jest.Mock;
      await AsyncStorage.setItem('lucarne.plex.session', JSON.stringify(sessionAt(DEAD)));
      await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
      render(<AppNavigator />);
      for (let second = 0; second < 10; second += 1) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(1000);
        });
      }
      expect(await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' })).toBeTruthy();
      await waitFor(() => expect(buttonFocused('Réessayer')).toBe(true));
    } finally {
      jest.useRealTimers();
    }
  });

  it('serveur injoignable dans une bibliothèque : message, Réessayer', async () => {
    installServer({ '/library/sections': () => ({ status: 500 }) });
    await startWith();
    await toTabs();
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    expect(await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' })).toBeTruthy();
    expect(buttonFocused('Réessayer')).toBe(true);
  });
});

describe('fiches', () => {
  it('fiche film : image de fond, métadonnées, progression, panneau Fichier · Audio · Sous-titres ; focus sur Reprendre à 41:12, Retour ramène à l’accueil', async () => {
    installServer();
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await holdOk();

    expect(await screen.findByTestId('detail-screen')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'La Lanterne du phare' })).toBeTruthy();
    expect(screen.getByText('Films')).toBeTruthy();
    expect(screen.getByText(/Une gardienne reprend le phare/)).toBeTruthy();
    expect(screen.getByText('2019 · 2 h 00 · Drame · Tous publics')).toBeTruthy();
    expect(within(screen.getByTestId('detail-quality')).getByText('4K')).toBeTruthy();
    expect(within(screen.getByTestId('detail-progress')).getByText('encore 1 h 19')).toBeTruthy();
    const badges = within(screen.getByTestId('detail-screen')).getByTestId('language-badges', {
      includeHiddenElements: true,
    });
    expect(within(badges).getByText('VF', { includeHiddenElements: true })).toBeTruthy();
    expect(within(badges).getByText('VA', { includeHiddenElements: true })).toBeTruthy();
    expect(within(badges).queryByText('ST FR', { includeHiddenElements: true })).toBeNull();
    const panel = screen.getByTestId('detail-tracks');
    expect(within(panel).getByText('4K · HEVC · MKV')).toBeTruthy();
    expect(within(panel).getByText('Français, Anglais')).toBeTruthy();
    expect(within(panel).getByText(/^Français · Forcés/)).toBeTruthy();
    expect(screen.getByTestId('backdrop')).toBeTruthy();
    expect(screen.getByTestId('material')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revenir' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Depuis le début' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Audio et sous-titres' })).toBeTruthy();
    expect(buttonFocused('Reprendre à 41:12')).toBe(true);
    expect(buttonFocused('Depuis le début')).toBe(false);
    expectMicroCopy();

    await press(SupportedKeys.Right);
    expect(buttonFocused('Depuis le début')).toBe(true);
    await press(SupportedKeys.Right);
    expect(buttonFocused('Audio et sous-titres')).toBe(true);
    await press(SupportedKeys.Right);
    expect(buttonFocused('Marquer comme vu')).toBe(true);
    await press(SupportedKeys.Right);
    expect(buttonFocused('Marquer comme vu')).toBe(true);
    await press(SupportedKeys.Down);
    expect(buttonFocused('Marquer comme vu')).toBe(true);

    await press(SupportedKeys.Back);
    await waitFor(() => expect(screen.queryByTestId('detail-screen')).toBeNull());
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('focus-lift')).toHaveLength(1));
    expect(focusedCardIn('row-resume-0')).toBe(true);
  });

  it('fiche d’épisode : ne lit aucun événement de mise en page que Vega efface', async () => {
    installServer();
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Right);
    await holdOk();
    await screen.findByRole('header', { name: 'Le retour des marées' });
    const detail = await screen.findByTestId('detail-screen');
    const hasLayout = (node: { props: { onLayout?: unknown } }) => typeof node.props.onLayout === 'function';
    expect([detail, ...detail.findAll(hasLayout)].filter(hasLayout)).toHaveLength(0);
  });

  it('parcours à la télécommande : accueil, Séries, fiche série, saison, fiche d’épisode, puis retour pas à pas', async () => {
    installServer();
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByTestId('library-grid');
    expect(screen.getByRole('header', { name: 'Séries' })).toBeTruthy();
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Enter);

    expect(await screen.findByTestId('detail-screen')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Les Tilleuls' })).toBeTruthy();
    expect(screen.getByText('2 saisons · 2022')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Épisodes spéciaux' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saison 2' }).props.accessibilityState.selected).toBe(true);
    expect(await screen.findByRole('button', { name: /^3 · Les voisins/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^4 · Le retour des marées/ })).toBeTruthy();
    expect(buttonFocused('Reprendre S2 · É4')).toBe(true);
    expectMicroCopy();

    await press(SupportedKeys.Down);
    await press(SupportedKeys.Down);
    expect(focusedCardIn('episode-1')).toBe(true);
    await holdOk();
    await waitFor(() => expect(screen.getByRole('header', { name: 'Le retour des marées' })).toBeTruthy());
    expect(screen.getByText('45 min')).toBeTruthy();
    expect(within(screen.getByTestId('detail-quality')).getByText('720p')).toBeTruthy();
    expect(buttonFocused('Reprendre à 13:00')).toBe(true);
    expect(screen.getByTestId('detail-overline')).toHaveTextContent('Les Tilleuls · Saison 2 · Épisode 4');
    expect(screen.queryByRole('button', { name: 'Revenir' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Depuis le début' })).toBeTruthy();
    expectMicroCopy();

    await press(SupportedKeys.Back);
    await waitFor(() => expect(screen.getByRole('header', { name: 'Les Tilleuls' })).toBeTruthy());
    await waitFor(() => expect(focusedCardIn('episode-1')).toBe(true));
    await press(SupportedKeys.Back);
    expect(choiceFocused('Saison 2')).toBe(true);
    expect(screen.getByTestId('detail-screen')).toBeTruthy();
    await press(SupportedKeys.Back);
    expect(await screen.findByTestId('library-grid')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('focus-lift')).toHaveLength(1));
  });

  it('ouvre la fiche série avec une seule requête pour les épisodes de la saison par défaut', async () => {
    const calls = installServer();
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Enter);
    await screen.findByRole('button', { name: /^3 · Les voisins/ });
    expect(calls.filter((c) => c.url.includes('/library/metadata/201/children'))).toHaveLength(1);
  });

  it('épisodes en erreur : la fiche reste affichée, l’erreur est dans la rangée', async () => {
    installServer({ '/library/metadata/201/children': () => ({ status: 500 }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Enter);
    expect(await screen.findByTestId('episodes-error')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Les Tilleuls' })).toBeTruthy();
    expect(screen.queryByTestId('detail-error')).toBeNull();
  });

  it('changer de saison garde le focus sur la saison choisie', async () => {
    installServer({ '/library/metadata/300/children': () => ({ body: fixture('children-episodes') }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Enter);
    await screen.findByRole('button', { name: /^3 · Les voisins/ });
    await press(SupportedKeys.Down);
    await waitFor(() => expect(choiceFocused('Saison 2')).toBe(true));

    await press(SupportedKeys.Left);
    expect(choiceFocused('Épisodes spéciaux')).toBe(true);
    await press(SupportedKeys.Enter);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Épisodes spéciaux' }).props.accessibilityState.selected).toBe(true),
    );
    await screen.findByRole('button', { name: /^3 · Les voisins/ });
    expect(choiceFocused('Épisodes spéciaux')).toBe(true);
    expect(choiceFocused('Saison 2')).toBe(false);
  });

  it('fiche introuvable : message et Revenir', async () => {
    installServer({ '/library/metadata/101': () => ({ body: { MediaContainer: { size: 0 } } }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await holdOk();
    expect(await screen.findByText('Cette fiche n’existe plus sur le serveur.')).toBeTruthy();
    expect(buttonFocused('Revenir')).toBe(true);
  });

  it('fiche en erreur : serveur injoignable, Réessayer, Revenir', async () => {
    installServer({ '/library/metadata/101': () => ({ status: 500 }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await holdOk();
    expect(await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' })).toBeTruthy();
    expect(buttonFocused('Réessayer')).toBe(true);
    await press(SupportedKeys.Back);
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
  });
});

describe('rangées de l’accueil', () => {
  const card = (ratingKey: string, title: string) =>
    ({ ratingKey, type: 'movie', title, year: 2020, summary: '', thumb: null, media: [] }) as unknown as PlexItem;
  const row = (prefix: string) => [card(`${prefix}1`, `${prefix} un`), card(`${prefix}2`, `${prefix} deux`)];
  const view = (data: HomeData) => (
    <PlexProvider>
      <SpatialNavigationRoot>
        <HomeContentView
          resource={{ status: 'ready', data }}
          onOpen={() => undefined}
          onRetry={() => undefined}
          onChangeServer={() => undefined}
        />
      </SpatialNavigationRoot>
    </PlexProvider>
  );

  it('garde le focus sur sa carte quand une rangée plus haute se remplit au rechargement', async () => {
    const { rerender } = render(view({ resume: [], onDeck: row('d'), recent: row('r') }));
    await waitFor(() => expect(focusedCardIn('row-on-deck-0')).toBe(true));
    rerender(view({ resume: row('c'), onDeck: row('d'), recent: row('r') }));
    await screen.findByTestId('row-resume-0');
    expect(focusedCardIn('row-on-deck-0')).toBe(true);
    expect(focusedCardIn('row-resume-0')).toBe(false);
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
  });
});

describe('défilement des rangées de l’accueil', () => {
  const card = (ratingKey: string) =>
    ({
      ratingKey,
      type: 'movie',
      title: ratingKey,
      year: 2020,
      summary: '',
      thumb: null,
      media: [],
    }) as unknown as PlexItem;

  it('laisse le titre de la rangée sous la barre du haut quand une carte a le focus', async () => {
    render(
      <PlexProvider>
        <SpatialNavigationRoot>
          <HomeContentView
            resource={{ status: 'ready', data: { resume: [card('a1')], onDeck: [card('b1')], recent: [] } }}
            onOpen={() => undefined}
            onRetry={() => undefined}
            onChangeServer={() => undefined}
          />
        </SpatialNavigationRoot>
      </PlexProvider>,
    );
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    const offset = screen.UNSAFE_getByType(SpatialNavigationScrollView).props.offsetFromStart;
    expect(offset).toBeCloseTo(scaledPixels(HOME_ROWS_OFFSET));
    expect(HOME_ROWS_OFFSET).toBeGreaterThanOrEqual(layout.focusInset + typeScale.rowTitle.lineHeight);
  });
});

describe('re-sondage au lancement', () => {
  it('retombe sur la sélection de connexion quand l’adresse enregistrée ne répond plus, et met la session à jour', async () => {
    const calls = installServer({}, { liveOnly: true });
    await startWith(DEAD);
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    const stored = JSON.parse((await AsyncStorage.getItem('lucarne.plex.session')) ?? 'null');
    expect(stored.server.uri).toBe(LIVE);
    expect(stored.token).toBe(ACCOUNT_TOKEN);
    expect(calls[0].url).toBe(`${DEAD}/identity`);
    expect(calls.some((c) => c.url.startsWith('https://plex.tv/api/v2/resources'))).toBe(true);
  });

  it('ne sonde qu’une fois au lancement, même quand l’adresse enregistrée change', async () => {
    const calls = installServer({}, { liveOnly: true });
    await startWith(DEAD);
    expect(await screen.findByRole('header', { name: 'Reprendre' })).toBeTruthy();
    const identities = calls.filter((c) => c.url.endsWith('/identity')).map((c) => c.url);
    expect(identities).toEqual([`${DEAD}/identity`, `${LIVE}/identity`]);
    expect(calls.filter((c) => c.url.startsWith('https://plex.tv/api/v2/resources'))).toHaveLength(1);
  });

  it('garde la session et dit que le serveur ne répond pas quand rien ne répond', async () => {
    installServer({}, { liveOnly: true });
    global.fetch = jest.fn(async () => {
      throw new TypeError('hors ligne');
    }) as jest.Mock;
    await startWith(DEAD);
    expect(
      await screen.findByRole('header', { name: 'Le serveur Plex ne répond pas' }, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.queryByText(/Serveur :/)).toBeNull();
    const stored = JSON.parse((await AsyncStorage.getItem('lucarne.plex.session')) ?? 'null');
    expect(stored.server.uri).toBe(DEAD);
  });
});

describe('grille : retour à la ligne avec Gauche et Droite', () => {
  const moviesOf = (count: number) => ({
    MediaContainer: {
      size: count,
      totalSize: count,
      Metadata: Array.from({ length: count }, (_, i) => ({
        ratingKey: String(500 + i),
        type: 'movie',
        title: `Film ${i}`,
        thumb: `/library/metadata/${500 + i}/thumb/1`,
      })),
    },
  });

  const openFilms = async (count: number) => {
    installServer({ '/library/sections/1/all': () => ({ body: moviesOf(count) }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByTestId('library-grid');
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
  };

  const focusedIndex = (count: number): number[] =>
    Array.from({ length: count }, (_, i) => i).filter((i) => {
      const nodes = screen.queryAllByTestId(`library-card-${i}`);
      return nodes.length > 0 && within(nodes[0]).queryByTestId('focus-lift') !== null;
    });

  const rightTimes = async (times: number) => {
    for (let i = 0; i < times; i += 1) await press(SupportedKeys.Right);
  };

  it('Droite au bout d’une rangée passe à la première affiche de la suivante', async () => {
    await openFilms(GRID_COLUMNS * 3);
    await rightTimes(GRID_COLUMNS - 1);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS - 1}`)).toBe(true));
    await press(SupportedKeys.Right);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS}`)).toBe(true));
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
  });

  it('Gauche au début d’une rangée passe à la dernière affiche de la précédente', async () => {
    await openFilms(GRID_COLUMNS * 3);
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS}`)).toBe(true));
    await press(SupportedKeys.Left);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS - 1}`)).toBe(true));
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
  });

  it('lettre : apparaît sur un déplacement vertical, pas sur un déplacement dans la rangée', async () => {
    await openFilms(GRID_COLUMNS * 3);
    expect(screen.queryByTestId('letter-indicator', { includeHiddenElements: true })).toBeNull();
    await press(SupportedKeys.Right);
    expect(screen.queryByTestId('letter-indicator', { includeHiddenElements: true })).toBeNull();
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS + 1}`)).toBe(true));
    expect(screen.getByTestId('letter-indicator-text', { includeHiddenElements: true }).props.children).toBe('F');
  });

  it('Haut et Bas gardent la colonne, Gauche sur la toute première affiche ne bouge pas', async () => {
    await openFilms(GRID_COLUMNS * 3);
    await press(SupportedKeys.Left);
    expect(focusedIndex(GRID_COLUMNS * 3)).toEqual([0]);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS + 1}`)).toBe(true));
    await press(SupportedKeys.Up);
    await waitFor(() => expect(focusedCardIn('library-card-1')).toBe(true));
  });

  it('dernière rangée incomplète : Droite sur la dernière affiche ne bouge pas', async () => {
    const total = GRID_COLUMNS + 2;
    await openFilms(total);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Right);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS + 1}`)).toBe(true));
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    expect(focusedIndex(total)).toEqual([GRID_COLUMNS + 1]);
  });

  it('rangée d’une seule affiche : Gauche remonte au bout de la rangée pleine, Droite ne bouge pas', async () => {
    const total = GRID_COLUMNS + 1;
    await openFilms(total);
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS}`)).toBe(true));
    await press(SupportedKeys.Right);
    expect(focusedIndex(total)).toEqual([GRID_COLUMNS]);
    await press(SupportedKeys.Left);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS - 1}`)).toBe(true));
    await press(SupportedKeys.Right);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS}`)).toBe(true));
  });

  it('grille d’une seule affiche : Gauche et Droite ne bougent pas', async () => {
    await openFilms(1);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Left);
    expect(focusedIndex(1)).toEqual([0]);
  });

  it('depuis la barre du haut, Gauche et Droite ne touchent pas la grille', async () => {
    await openFilms(GRID_COLUMNS * 2);
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Left);
    expect(screen.queryAllByTestId('focus-lift')).toHaveLength(0);
  });

  it('la grille est rognée à son cadre : les affiches défilées ne passent pas sous la barre du haut', async () => {
    await openFilms(GRID_COLUMNS * 3);
    const clip = screen.getByTestId('library-grid-clip');
    expect(StyleSheet.flatten(clip.props.style)).toMatchObject({ overflow: 'hidden', flex: 1 });
    expect(within(clip).getByTestId('library-card-0')).toBeTruthy();
    expect(within(screen.getByTestId('library-grid')).getAllByTestId('library-grid-clip')).toHaveLength(1);
  });

  it('wrapTarget : bornes et direction', () => {
    expect(wrapTarget(null, Directions.RIGHT, 10)).toBeNull();
    expect(wrapTarget(0, Directions.LEFT, 10)).toBeNull();
    expect(wrapTarget(9, Directions.RIGHT, 10)).toBeNull();
    expect(wrapTarget(4, Directions.RIGHT, 10)).toBe(5);
    expect(wrapTarget(4, Directions.LEFT, 10)).toBe(3);
    expect(wrapTarget(4, Directions.UP, 10)).toBeNull();
    expect(wrapTarget(0, Directions.RIGHT, 1)).toBeNull();
  });
});

describe('compteur de la bibliothèque', () => {
  const pageWith = (type: 'movie' | 'show', shown: number, total: number) => ({
    MediaContainer: {
      size: shown,
      totalSize: total,
      Metadata: Array.from({ length: shown }, (_, i) => ({
        ratingKey: String(900 + i),
        type,
        title: `Titre ${i}`,
        thumb: `/library/metadata/${900 + i}/thumb/1`,
      })),
    },
  });

  const openTab = async (presses: number, replies: Parameters<typeof installServer>[0]) => {
    installServer(replies);
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    for (let i = 0; i < presses; i++) await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
  };

  it('Films : le total du serveur, pas le nombre de cartes chargées, après le chargement seulement', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    installServer({ '/library/sections/1/all': () => ({ body: pageWith('movie', 3, 1234) }) });
    const served = global.fetch;
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/library/sections/1/all')) await gate;
      return served(input, init);
    }) as jest.Mock;
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await waitFor(() => expect(screen.queryByTestId('library-grid')).toBeNull());
    expect(screen.queryByTestId('library-count')).toBeNull();
    expect(screen.queryByText(/film/)).toBeNull();
    await act(async () => release());
    expect(await screen.findByTestId('library-count')).toBeTruthy();
    expect(screen.getByTestId('library-count').props.children).toBe('1\u202f234\u00a0films');
    expect(screen.getByRole('header', { name: 'Films' })).toBeTruthy();
  });

  it('Séries : singulier pour une seule série', async () => {
    await openTab(2, { '/library/sections/2/all': () => ({ body: pageWith('show', 1, 1) }) });
    await screen.findByTestId('library-grid');
    expect(screen.getByTestId('library-count').props.children).toBe('1\u00a0série');
    expect(screen.getByRole('header', { name: 'Séries' })).toBeTruthy();
  });

  it('Séries : pluriel', async () => {
    await openTab(2, { '/library/sections/2/all': () => ({ body: pageWith('show', 2, 312) }) });
    await screen.findByTestId('library-grid');
    expect(screen.getByTestId('library-count').props.children).toBe('312\u00a0séries');
  });
});

describe('filtres rapides : VF, vus et non vus', () => {
  const TOTALS: Record<string, number> = {
    'movie|': 640,
    'movie|unwatched=1': 210,
    'movie|unwatched=0': 430,
    'movie|vf': 150,
    'movie|vf|unwatched=1': 24,
    'movie|vf|unwatched=0': 126,
    'show|': 160,
    'show|unwatched=1': 96,
    'show|unwatched=0': 64,
  };

  const bodyOf = (kind: 'movie' | 'show', total: number, start: number) => {
    const shown = Math.max(0, Math.min(60, total - start));
    return {
      MediaContainer: {
        size: shown,
        totalSize: total,
        Metadata: Array.from({ length: shown }, (_, k) => {
          const i = start + k;
          return {
            ratingKey: String((kind === 'movie' ? 700 : 3000) + i),
            type: kind,
            title: `${kind === 'movie' ? 'Film' : 'Série'} ${i}`,
            titleSort: `${String.fromCharCode(65 + Math.floor(i / GRID_COLUMNS))}${kind}`,
            thumb: `/library/metadata/${700 + i}/thumb/1`,
          };
        }),
      },
    };
  };

  const installFilteredServer = (override: (key: string) => number | undefined = () => undefined) => {
    installServer();
    const served = global.fetch;
    const queries: string[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const match = /^\/library\/sections\/([12])\/all$/.exec(url.pathname);
      if (!match) return served(input, init);
      queries.push(url.search);
      const kind = match[1] === '1' ? 'movie' : 'show';
      const key = [
        kind,
        url.searchParams.get('audioLanguage') === 'fr' ? 'vf' : '',
        url.searchParams.has('unwatched') ? `unwatched=${url.searchParams.get('unwatched')}` : '',
      ]
        .filter((part, index) => index === 0 || part !== '')
        .join('|');
      const normalized = key.includes('|') ? key : `${key}|`;
      const total = override(normalized) ?? TOTALS[normalized] ?? 0;
      const start = Number((init?.headers as Record<string, string>)['X-Plex-Container-Start']);
      const body = bodyOf(kind, total, start);
      return { ok: true, status: 200, json: async () => body } as Response;
    }) as jest.Mock;
    return queries;
  };

  const goToTab = async (rights: number) => {
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    for (let i = 0; i < rights; i += 1) await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByTestId('library-grid');
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
  };
  const openFilms = () => goToTab(1);
  const openShows = () => goToTab(2);

  const chip = (name: string) => screen.getByRole('button', { name });
  const isOn = (name: string) => chip(name).props.accessibilityState.selected === true;
  const countText = () => screen.getByTestId('library-count').props.children;
  const waitCount = (text: string) => waitFor(() => expect(countText()).toBe(text));

  const toChips = async () => {
    await press(SupportedKeys.Up);
    const first = screen.queryByRole('button', { name: 'Tous les films' }) ? 'Tous les films' : 'Toutes les séries';
    expect(choiceFocused(first)).toBe(true);
  };
  const pick = async (name: string, from: string, steps: number) => {
    expect(choiceFocused(from)).toBe(true);
    for (let i = 0; i < Math.abs(steps); i += 1) await press(steps > 0 ? SupportedKeys.Right : SupportedKeys.Left);
    expect(choiceFocused(name)).toBe(true);
    await press(SupportedKeys.Enter);
  };

  it('Films : pastilles Tous, Non vus, Vus puis VF, Tous allumée, requête sans filtre, total complet', async () => {
    const queries = installFilteredServer();
    await openFilms();
    expect(isOn('Tous les films')).toBe(true);
    expect(isOn('Films non vus')).toBe(false);
    expect(isOn('Films vus')).toBe(false);
    expect(isOn('Films en VF')).toBe(false);
    expect(countText()).toBe('640 films');
    expect(queries[0]).toBe('?type=1&sort=titleSort:asc');
  });

  it('Séries : pastilles vu et non vu, aucune pastille VF', async () => {
    installFilteredServer();
    await openShows();
    expect(isOn('Toutes les séries')).toBe(true);
    expect(screen.getByRole('button', { name: 'Séries avec des épisodes non vus' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Séries entièrement vues' })).toBeTruthy();
    expect(screen.queryByTestId('library-filter-vf')).toBeNull();
    expect(countText()).toBe('160 séries');
  });

  it('Haut depuis la première rangée va aux pastilles, Bas revient à la première affiche', async () => {
    installFilteredServer();
    await openFilms();
    await toChips();
    expect(screen.queryAllByTestId('focus-lift')).toHaveLength(0);
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    expect(choiceFocused('Tous les films')).toBe(false);
    expect(screen.queryByTestId('letter-indicator', { includeHiddenElements: true })).toBeNull();
  });

  it('Gauche et Droite passent d’une pastille à l’autre, dans l’ordre, sans sortir de la rangée', async () => {
    installFilteredServer();
    await openFilms();
    await toChips();
    await press(SupportedKeys.Left);
    expect(choiceFocused('Tous les films')).toBe(true);
    for (const name of ['Films non vus', 'Films vus', 'Films en VF', 'Genre', 'Tri : titre']) {
      await press(SupportedKeys.Right);
      expect(choiceFocused(name)).toBe(true);
    }
    await press(SupportedKeys.Right);
    expect(choiceFocused('Tri : titre')).toBe(true);
    await press(SupportedKeys.Left);
    expect(choiceFocused('Genre')).toBe(true);
  });

  it('Non vus : requête unwatched=1, total filtré, la pastille garde le focus', async () => {
    const queries = installFilteredServer();
    await openFilms();
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await waitFor(() => expect(isOn('Films non vus')).toBe(true));
    await waitCount('210 films non vus');
    expect(queries.at(-1)).toContain('unwatched=1');
    expect(queries.at(-1)).not.toContain('audioLanguage');
    expect(isOn('Tous les films')).toBe(false);
    expect(choiceFocused('Films non vus')).toBe(true);
    expect(screen.queryAllByTestId('focus-lift')).toHaveLength(0);
  });

  it('Vus puis Tous : unwatched=0, puis plus de paramètre', async () => {
    const queries = installFilteredServer();
    await openFilms();
    await toChips();
    await pick('Films vus', 'Tous les films', 2);
    await waitCount('430 films vus');
    expect(queries.at(-1)).toContain('unwatched=0');
    await pick('Tous les films', 'Films vus', -2);
    await waitCount('640 films');
    expect(queries.at(-1)).not.toContain('unwatched');
  });

  it('les filtres se combinent : VF et Non vus donnent audioLanguage=fr&unwatched=1', async () => {
    const queries = installFilteredServer();
    await openFilms();
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await waitCount('210 films non vus');
    await pick('Films en VF', 'Films non vus', 2);
    await waitCount('24 films non vus en VF');
    expect(queries.at(-1)).toContain('type=1&sort=titleSort:asc&audioLanguage=fr&unwatched=1');
    expect(isOn('Films non vus')).toBe(true);
    expect(isOn('Films en VF')).toBe(true);
    await pick('Films vus', 'Films en VF', -1);
    await waitCount('126 films vus en VF');
    await pick('Films en VF', 'Films vus', 1);
    await waitCount('430 films vus');
    expect(queries.at(-1)).not.toContain('audioLanguage');
  });

  it('pendant le rechargement : ni nombre ni grille, les pastilles restent et gardent le focus', async () => {
    installFilteredServer();
    const served = global.fetch;
    await openFilms();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('unwatched=1')) await gate;
      return served(input, init);
    }) as jest.Mock;
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await waitFor(() => expect(screen.queryByTestId('library-grid')).toBeNull());
    expect(screen.queryByTestId('library-count')).toBeNull();
    expect(screen.getByTestId('loading')).toBeTruthy();
    expect(choiceFocused('Films non vus')).toBe(true);
    await act(async () => release());
    await waitCount('210 films non vus');
    expect(choiceFocused('Films non vus')).toBe(true);
  });

  it('liste filtrée : la lettre et le retour à la ligne continuent de marcher', async () => {
    installFilteredServer();
    await openFilms();
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await waitCount('210 films non vus');
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    expect(screen.queryByTestId('letter-indicator', { includeHiddenElements: true })).toBeNull();
    await press(SupportedKeys.Down);
    await waitFor(() => expect(focusedCardIn(`library-card-${GRID_COLUMNS}`)).toBe(true));
    expect(screen.getByTestId('letter-indicator-text', { includeHiddenElements: true }).props.children).toBe('B');
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Left);
    await press(SupportedKeys.Right);
    await waitFor(() => expect(focusedCardIn('library-card-1')).toBe(true));
  });

  it('Séries : Vus donne « 64 séries vues », Non vus « 96 séries non vues »', async () => {
    const queries = installFilteredServer();
    await openShows();
    await toChips();
    await pick('Séries entièrement vues', 'Toutes les séries', 2);
    await waitCount('64 séries vues');
    expect(queries.at(-1)).toContain('type=2&sort=titleSort:asc&unwatched=0');
    await pick('Séries avec des épisodes non vus', 'Séries entièrement vues', -1);
    await waitCount('96 séries non vues');
    expect(queries.at(-1)).toContain('unwatched=1');
  });

  it('un seul élément : singulier et accord', async () => {
    installFilteredServer((key) => (key === 'show|unwatched=0' ? 1 : key === 'movie|unwatched=1' ? 1 : undefined));
    await openShows();
    await toChips();
    await pick('Séries entièrement vues', 'Toutes les séries', 2);
    await waitCount('1 série vue');
  });

  it('aucun résultat : message accordé, pastilles encore là, on revient à Tous', async () => {
    installFilteredServer((key) => (key === 'show|unwatched=1' ? 0 : undefined));
    await openShows();
    await toChips();
    await pick('Séries avec des épisodes non vus', 'Toutes les séries', 1);
    expect(await screen.findByText('Aucune série non vue')).toBeTruthy();
    expect(isOn('Séries avec des épisodes non vus')).toBe(true);
    expect(choiceFocused('Séries avec des épisodes non vus')).toBe(true);
    expectMicroCopy();
    await pick('Toutes les séries', 'Séries avec des épisodes non vus', -1);
    await screen.findByTestId('library-grid');
    expect(isOn('Toutes les séries')).toBe(true);
  });

  it('aucun film non vu en VF', async () => {
    installFilteredServer((key) => (key === 'movie|vf|unwatched=1' ? 0 : undefined));
    await openFilms();
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await waitCount('210 films non vus');
    await pick('Films en VF', 'Films non vus', 2);
    expect(await screen.findByText('Aucun film non vu en VF')).toBeTruthy();
    await pick('Films vus', 'Films en VF', -1);
    await waitCount('126 films vus en VF');
  });

  it('aucun film en VF : message, pastille encore là', async () => {
    installFilteredServer((key) => (key === 'movie|vf' ? 0 : undefined));
    await openFilms();
    await toChips();
    await pick('Films en VF', 'Tous les films', 3);
    expect(await screen.findByText('Aucun film en VF')).toBeTruthy();
    expect(isOn('Films en VF')).toBe(true);
    expect(choiceFocused('Films en VF')).toBe(true);
    await press(SupportedKeys.Enter);
    await screen.findByTestId('library-grid');
    expect(isOn('Films en VF')).toBe(false);
  });

  it('bibliothèque vide sans filtre : pas de pastilles', async () => {
    installServer({ '/library/sections/1/all': () => ({ body: { MediaContainer: { size: 0, totalSize: 0 } } }) });
    await startWith();
    await screen.findByRole('header', { name: 'Reprendre' });
    await waitFor(() => expect(focusedCardIn('row-resume-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByTestId('library-empty');
    expect(screen.queryByTestId('library-filter-all')).toBeNull();
    expect(screen.queryByTestId('library-filter-vf')).toBeNull();
  });

  it('les filtres restent pendant la session, un état par type, d’un onglet à l’autre', async () => {
    const queries = installFilteredServer();
    await openFilms();
    await toChips();
    await pick('Films non vus', 'Tous les films', 1);
    await pick('Films en VF', 'Films non vus', 2);
    await waitCount('24 films non vus en VF');
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Right);
    await press(SupportedKeys.Enter);
    await screen.findByRole('header', { name: 'Séries' });
    await waitCount('160 séries');
    expect(isOn('Toutes les séries')).toBe(true);
    await waitFor(() => expect(focusedCardIn('library-card-0')).toBe(true));
    await press(SupportedKeys.Up);
    await press(SupportedKeys.Up);
    if (choiceFocused('Accueil')) await press(SupportedKeys.Right);
    if (choiceFocused('Séries')) await press(SupportedKeys.Left);
    expect(choiceFocused('Films')).toBe(true);
    await press(SupportedKeys.Enter);
    await waitFor(() => expect(screen.queryByTestId('library-filter-vf')).not.toBeNull());
    await waitCount('24 films non vus en VF');
    expect(isOn('Films non vus')).toBe(true);
    expect(isOn('Films en VF')).toBe(true);
    expect(queries.at(-1)).toContain('audioLanguage=fr&unwatched=1');
  });

  it('la page suivante garde les filtres', async () => {
    const urls: string[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
      if (url.pathname === '/identity') return reply({});
      if (url.pathname === '/library/sections') return reply(fixture('library-sections'));
      if (url.pathname.endsWith('/firstCharacter')) return { ok: false, status: 404 } as Response;
      const start = Number((init?.headers as Record<string, string>)['X-Plex-Container-Start']);
      urls.push(`${url.search}@${start}`);
      return reply(bodyOf('movie', 100, start));
    }) as jest.Mock;
    await AsyncStorage.setItem('lucarne.plex.session', JSON.stringify(sessionAt(LIVE)));
    await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
    const view = renderHook(() => useLibrary('movie', { audioLanguage: 'fr', unwatched: true }), {
      wrapper: PlexProvider,
    });
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
    await act(async () => view.result.current.loadMore());
    await waitFor(() => expect(urls).toHaveLength(2));
    expect(urls).toEqual([
      '?type=1&sort=titleSort:asc&audioLanguage=fr&unwatched=1@0',
      '?type=1&sort=titleSort:asc&audioLanguage=fr&unwatched=1@60',
    ]);
  });
});

describe('pagination d’une bibliothèque', () => {
  const pageOf = (start: number, count: number, total: number) => ({
    MediaContainer: {
      totalSize: total,
      Metadata: Array.from({ length: count }, (_, i) => ({
        ratingKey: String(start + i),
        type: 'movie',
        title: `Film ${start + i}`,
      })),
    },
  });

  async function mountLibrary(pages: (offset: number) => unknown) {
    const offsets: string[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
      if (url.pathname === '/identity') return reply({});
      if (url.pathname === '/library/sections') return reply(fixture('library-sections'));
      if (url.pathname.endsWith('/firstCharacter')) return { ok: false, status: 404 } as Response;
      const offset = (init?.headers as Record<string, string>)['X-Plex-Container-Start'];
      offsets.push(offset);
      return reply(pages(Number(offset)));
    }) as jest.Mock;
    await AsyncStorage.setItem('lucarne.plex.session', JSON.stringify(sessionAt(LIVE)));
    await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
    const view = renderHook(() => useLibrary('movie'), { wrapper: PlexProvider });
    await waitFor(() => expect(view.result.current.state.status).toBe('ready'));
    return { view, offsets };
  }

  const count = (view: { result: { current: { state: { status: string; items?: unknown[] } } } }) =>
    view.result.current.state.items?.length;

  it('charge la page suivante au bas de la grille, jusqu’au total', async () => {
    const { view, offsets } = await mountLibrary((offset) => pageOf(offset, Math.min(60, 100 - offset), 100));
    expect(count(view)).toBe(60);
    await act(async () => view.result.current.loadMore());
    await waitFor(() => expect(count(view)).toBe(100));
    await act(async () => view.result.current.loadMore());
    expect(offsets).toEqual(['0', '60']);
  });

  it('s’arrête quand le serveur renvoie des éléments déjà connus, sans boucler', async () => {
    const { view, offsets } = await mountLibrary(() => pageOf(0, 2, 500));
    await act(async () => view.result.current.loadMore());
    await waitFor(() => expect(offsets).toEqual(['0', '2']));
    await act(async () => view.result.current.loadMore());
    expect(count(view)).toBe(2);
    expect(offsets).toEqual(['0', '2']);
  });

  it('ne lance pas deux chargements en même temps', async () => {
    const { view, offsets } = await mountLibrary((offset) => pageOf(offset, 60, 500));
    await act(async () => {
      view.result.current.loadMore();
      view.result.current.loadMore();
    });
    await waitFor(() => expect(count(view)).toBe(120));
    expect(offsets).toEqual(['0', '60']);
  });
});

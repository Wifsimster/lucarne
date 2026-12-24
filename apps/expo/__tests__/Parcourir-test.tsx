import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppNavigator, colors, motion } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { railStep } from '@lucarne/shared-ui/src/components/LetterRail';
import { genreName, groupGenres } from '@lucarne/shared-ui/src/plex/genres';
import { extendTo, missingPages, withPage, withWatchState } from '@lucarne/shared-ui/src/plex/libraryPages';
import { isPlaceholder } from '@lucarne/shared-ui/src/plex/placeholder';
import { GRID_COLUMNS } from '@lucarne/shared-ui/src/screens/LibraryContent';
import type { PlexItem } from '@lucarne/plex';
import { expectMicroCopyOf, stringsOf } from '../test-support/microCopy';
import { pressSettled as press, SupportedKeys } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const { Up, Down, Left, Right, Enter, Back } = SupportedKeys;

const LIVE = 'https://192-0-2-10.aaaa1111.plex.direct:32400';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PER_LETTER = 10;
const TOTAL = ALPHABET.length * PER_LETTER;
const FIRST_M = ALPHABET.indexOf('M') * PER_LETTER;

interface ServerOptions {
  letters?: () => { status?: number; body?: unknown };
  genres?: () => { status?: number; body?: unknown };
  watchedLater?: ReadonlySet<string>;
}

const film = (index: number, watched = false) => ({
  ratingKey: String(1000 + index),
  type: 'movie',
  title: `${ALPHABET[Math.floor(index / PER_LETTER)]} film ${index % PER_LETTER}`,
  year: 2001,
  duration: 5400000,
  viewCount: watched ? 1 : 0,
});

const lettersBody = (size = PER_LETTER) => ({
  MediaContainer: { Directory: [...ALPHABET].map((title) => ({ key: title, title, size })) },
});

const genresBody = {
  MediaContainer: {
    Directory: [
      { key: '12', title: 'Drame' },
      { key: '34', title: 'Comedy' },
      { key: '56', title: 'Comédie' },
      { key: '78', title: 'Action & Adventure' },
    ],
  },
};

function installServer({ letters, genres, watchedLater }: ServerOptions = {}) {
  const pages: string[] = [];
  const opened: string[] = [];
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const reply = ({ status = 200, body = {} }: { status?: number; body?: unknown }) =>
      ({ ok: status < 300, status, json: async () => body }) as Response;
    if (url.pathname === '/identity') return reply({});
    if (url.pathname === '/library/sections') {
      return reply({
        body: {
          MediaContainer: {
            Directory: [
              { key: '1', type: 'movie', title: 'Films' },
              { key: '2', type: 'show', title: 'Séries' },
            ],
          },
        },
      });
    }
    if (url.pathname === '/hubs/continueWatching') {
      return reply({ body: { MediaContainer: { Hub: [{ Metadata: [{ ...film(0), viewOffset: 60000 }] }] } } });
    }
    if (url.pathname === '/library/sections/1/firstCharacter') return reply(letters?.() ?? { body: lettersBody() });
    if (url.pathname === '/library/sections/1/genre') return reply(genres?.() ?? { body: genresBody });
    if (url.pathname === '/library/sections/1/all') {
      const headers = init?.headers as Record<string, string>;
      const start = Number(headers['X-Plex-Container-Start']);
      const size = Number(headers['X-Plex-Container-Size']);
      pages.push(`${url.search}@${start}`);
      const count = Math.max(0, Math.min(size, TOTAL - start));
      return reply({
        body: {
          MediaContainer: { totalSize: TOTAL, Metadata: Array.from({ length: count }, (_, i) => film(start + i)) },
        },
      });
    }
    const match = /^\/library\/metadata\/(\d+)$/.exec(url.pathname);
    if (match) {
      opened.push(match[1]);
      const seen = watchedLater?.has(match[1]) ?? false;
      return reply({ body: { MediaContainer: { Metadata: [film(Number(match[1]) - 1000, seen)] } } });
    }
    return reply({ status: 404 });
  }) as jest.Mock;
  return { pages, opened };
}

type TestNode = ReturnType<typeof screen.getByRole>;

const filled = (testID: string): boolean => {
  const walk = (node: TestNode): boolean =>
    StyleSheet.flatten(node.props?.style)?.backgroundColor === colors.focusFill ||
    node.children.some((child: unknown) => typeof child !== 'string' && walk(child as TestNode));
  const node = screen.queryByTestId(testID);
  return node !== null && walk(node);
};
const cardFocused = (index: number) => {
  const node = screen.queryByTestId(`library-card-${index}`);
  return node !== null && within(node).queryByTestId('focus-lift') !== null;
};
const railLetter = () => screen.queryByTestId('rail-focused')?.props.children ?? null;
const bigLetter = () => screen.queryByTestId('letter-indicator', { includeHiddenElements: true });
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const pressTimes = async (key: SupportedKeys, count: number) => {
  for (let i = 0; i < count; i += 1) await press(key);
};

async function openFilms(options?: ServerOptions) {
  const server = installServer(options);
  await AsyncStorage.setItem(
    'lucarne.plex.session',
    JSON.stringify({
      token: 'jeton-compte-factice',
      server: { id: 'nas', name: 'NAS', uri: LIVE, accessToken: 'jeton-serveur-factice', connection: 'local' },
    }),
  );
  await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
  render(<AppNavigator />);
  await screen.findByTestId('home-screen', {}, { timeout: 4000 });
  await screen.findByRole('header', { name: 'Reprendre' });
  await waitFor(() => expect(within(screen.getByTestId('row-resume-0')).queryByTestId('focus-lift')).not.toBeNull());
  await press(Up);
  await press(Right);
  await press(Enter);
  await screen.findByTestId('library-grid');
  await waitFor(() => expect(cardFocused(0)).toBe(true));
  return server;
}

const toRail = async () => {
  await screen.findByTestId('letter-rail');
  await pressTimes(Right, GRID_COLUMNS);
};

const toChip = async (testID: string) => {
  await press(Up);
  for (let i = 0; i < 6 && !filled(testID); i += 1) await press(Right);
  expect(filled(testID)).toBe(true);
};

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
});

afterEach(() => jest.useRealTimers());

describe('rail A à Z', () => {
  it('montre une ligne par lettre et entre sur la lettre de la rangée', async () => {
    await openFilms();
    await toRail();
    expect(screen.getAllByTestId(/^rail-[A-Z#]$/)).toHaveLength(ALPHABET.length);
    expect(railLetter()).toBe('A');
    expect(cardFocused(GRID_COLUMNS - 1)).toBe(false);
  });

  it('Gauche sans avoir bougé revient à la carte quittée', async () => {
    await openFilms();
    await toRail();
    await press(Left);
    expect(cardFocused(GRID_COLUMNS - 1)).toBe(true);
    expect(railLetter()).toBeNull();
  });

  it('la grille suit après l’arrêt sur une lettre, sans charger les lettres traversées', async () => {
    const { pages } = await openFilms();
    await toRail();
    const before = pages.length;
    await pressTimes(Down, ALPHABET.indexOf('M'));
    expect(railLetter()).toBe('M');
    expect(within(bigLetter()!).getByText('M', { includeHiddenElements: true })).toBeTruthy();
    expect(pages).toHaveLength(before);
    await wait(motion.letter.followMs + 50);
    expect(pages.slice(before).map((page) => page.split('@')[1])).toEqual(['60', '120']);
    expect(railLetter()).toBe('M');
    expect(screen.getByTestId(`library-card-${FIRST_M}`)).toBeTruthy();
    await press(Left);
    expect(cardFocused(FIRST_M)).toBe(true);
    expect(screen.getByRole('button', { name: /^M film 0/ })).toBeTruthy();
  });

  it('Gauche avant l’arrêt va quand même au premier titre de la lettre', async () => {
    await openFilms();
    await toRail();
    await pressTimes(Down, 2);
    await press(Left);
    expect(cardFocused(2 * PER_LETTER)).toBe(true);
    await wait(motion.letter.followMs + 50);
    expect(cardFocused(2 * PER_LETTER)).toBe(true);
  });

  it('OK sur une lettre donne le focus à son premier titre, chargé ensuite', async () => {
    await openFilms();
    await toRail();
    await pressTimes(Down, 25);
    expect(railLetter()).toBe('Z');
    await press(Enter);
    expect(cardFocused(25 * PER_LETTER)).toBe(true);
    await screen.findByRole('button', { name: /^Z film 0/ });
    expect(cardFocused(25 * PER_LETTER)).toBe(true);
  });

  it('remonter après un saut charge les pages laissées de côté', async () => {
    const { pages } = await openFilms();
    await toRail();
    await pressTimes(Down, 25);
    await press(Enter);
    await wait(0);
    expect(pages.map((page) => page.split('@')[1])).not.toContain('120');
    await pressTimes(Up, 8);
    await waitFor(() => expect(pages.map((page) => page.split('@')[1])).toContain('120'));
    expect(new Set(pages).size).toBe(pages.length);
  });

  it('sortir du rail par le haut oublie la lettre visée', async () => {
    await openFilms();
    await toRail();
    await press(Down);
    expect(railLetter()).toBe('B');
    await press(Up);
    await press(Up);
    expect(railLetter()).toBeNull();
    await press(Down);
    expect(railLetter()).toBe('A');
    await press(Left);
    expect(cardFocused(GRID_COLUMNS - 1)).toBe(true);
  });

  it('un changement de filtre ramène le rail à la première lettre', async () => {
    const letters = () => ({
      body: {
        MediaContainer: {
          Directory: [
            { key: 'A', title: 'A', size: 2 },
            { key: 'B', title: 'B', size: TOTAL - 2 },
          ],
        },
      },
    });
    const current = () =>
      screen
        .getAllByTestId(/^rail-[A-Z#]$/)
        .filter((node) => node.props.accessibilityState.selected)
        .map((node) => node.props.testID);
    const { pages } = await openFilms({ letters });
    await screen.findByTestId('letter-rail');
    expect(current()).toEqual(['rail-A']);
    await pressTimes(Right, 3);
    expect(current()).toEqual(['rail-B']);
    await toChip('library-filter-unwatched');
    await press(Enter);
    await waitFor(() => expect(pages.at(-1)).toContain('unwatched=1'));
    await waitFor(() => expect(current()).toEqual(['rail-A']));
  });

  it.each([
    ['le serveur refuse', () => ({ status: 404 })],
    ['la somme ne vaut pas le total', () => ({ body: lettersBody(PER_LETTER - 1) })],
  ])('pas de rail quand %s, et la grille marche comme avant', async (_, letters) => {
    await openFilms({ letters });
    await wait(0);
    expect(screen.queryByTestId('letter-rail')).toBeNull();
    await press(Down);
    expect(cardFocused(GRID_COLUMNS)).toBe(true);
  });

  it('serre les lignes quand il y a beaucoup de lettres, jamais plus de 32', () => {
    expect(railStep(5)).toBe(32);
    expect(railStep(27) * 27).toBeLessThanOrEqual(860);
    expect(railStep(40)).toBeLessThan(32);
  });
});

describe('genre et tri', () => {
  it('ouvre la feuille sur la colonne demandée, Retour la ferme et rend le focus à la pastille', async () => {
    await openFilms();
    await toChip('library-browse-genre');
    await press(Enter);
    await waitFor(() => expect(filled('library-genre-all')).toBe(true));
    await press(Back);
    await wait(motion.sheet.closeMs + 100);
    expect(screen.queryByTestId('library-sheet')).toBeNull();
    expect(screen.getByTestId('library-grid')).toBeTruthy();
    expect(filled('library-browse-genre')).toBe(true);
    await press(Right);
    await press(Enter);
    expect(filled('library-sort-title')).toBe(true);
  });

  it('réunit Comedy et Comédie, filtre sur les deux, nomme le genre dans la pastille et le total', async () => {
    const { pages } = await openFilms();
    await toChip('library-browse-genre');
    await press(Enter);
    await screen.findByText('Action et aventure');
    expect(screen.getAllByText('Comédie')).toHaveLength(1);
    await waitFor(() => expect(filled('library-genre-all')).toBe(true));
    await pressTimes(Down, 2);
    await press(Enter);
    await waitFor(() => expect(pages.at(-1)).toBe('?type=1&sort=titleSort:asc&genre=34,56@0'));
    expect(await screen.findByText(/ · Comédie$/)).toBeTruthy();
    await wait(motion.sheet.closeMs + 100);
    expect(filled('library-browse-genre')).toBe(true);
    expect(within(screen.getByTestId('library-browse-genre')).getByText('Comédie')).toBeTruthy();
  });

  it('trie par date d’ajout : ni rail ni lettre', async () => {
    const { pages } = await openFilms();
    await screen.findByTestId('letter-rail');
    await toChip('library-browse-sort');
    await press(Enter);
    await press(Down);
    expect(filled('library-sort-added')).toBe(true);
    await press(Enter);
    await waitFor(() => expect(pages.at(-1)).toBe('?type=1&sort=addedAt:desc@0'));
    await wait(motion.sheet.closeMs + 100);
    expect(screen.queryByTestId('letter-rail')).toBeNull();
    expect(within(screen.getByTestId('library-browse-sort')).getByText('Tri : ajout')).toBeTruthy();
    await pressTimes(Down, 2);
    expect(bigLetter()).toBeNull();
  });

  it('dit que les genres manquent sans empêcher le tri', async () => {
    await openFilms({ genres: () => ({ status: 500 }) });
    await toChip('library-browse-genre');
    await press(Enter);
    expect(await screen.findByText(copy.library.browse.noGenres)).toBeTruthy();
    await waitFor(() => expect(filled('library-genre-all')).toBe(true));
    await press(Right);
    expect(filled('library-sort-title')).toBe(true);
  });

  it('parle français, sans vouvoiement', () => {
    expectMicroCopyOf([
      ...stringsOf(copy.library.browse),
      ...stringsOf(copy.library.letters),
      ...stringsOf(copy.cards),
      copy.library.letters.letter('M'),
      copy.cards.left('3', true),
      copy.cards.left('1', false),
    ]);
  });
});

describe('retour de la fiche', () => {
  it('relit l’élément ouvert et pose la coche sans recharger la grille', async () => {
    const { pages, opened } = await openFilms({ watchedLater: new Set(['1001']) });
    await press(Right);
    expect(screen.queryByTestId('mark-watched', { includeHiddenElements: true })).toBeNull();
    await press(Enter);
    await screen.findByTestId('detail-screen');
    const loaded = pages.length;
    await press(Back);
    await waitFor(() =>
      expect(
        within(screen.getByTestId('library-card-1')).getByTestId('mark-watched', { includeHiddenElements: true }),
      ).toBeTruthy(),
    );
    expect(opened).toContain('1001');
    expect(pages).toHaveLength(loaded);
    expect(cardFocused(1)).toBe(true);
    expect(screen.getByRole('button', { name: /^A film 1, .*vu$/ })).toBeTruthy();
  });
});

describe('noms des genres', () => {
  it('traduit les noms anglais et garde les noms inconnus', () => {
    expect(['Adventure', 'Action & Adventure', 'Sci-Fi & Fantasy', 'Anime', 'Drame'].map(genreName)).toEqual([
      'Aventure',
      'Action et aventure',
      'Science-fiction et fantastique',
      'Anime',
      'Drame',
    ]);
  });

  it('réunit les doublons et trie sans tenir compte des accents', () => {
    expect(
      groupGenres([
        { key: '1', title: 'Horror' },
        { key: '2', title: 'Épopée' },
        { key: '3', title: 'Horreur' },
        { key: '4', title: 'Drame' },
      ]),
    ).toEqual([
      { name: 'Drame', keys: ['4'] },
      { name: 'Épopée', keys: ['2'] },
      { name: 'Horreur', keys: ['1', '3'] },
    ]);
  });
});

describe('pages d’une liste à trous', () => {
  const items = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => film(from + i) as unknown as PlexItem);

  it('étend la liste au total et pose une page à sa place', () => {
    const extended = extendTo(items(0, 60), 260);
    expect(extended).toHaveLength(260);
    expect(isPlaceholder(extended[60])).toBe(true);
    const placed = withPage({ items: extended, total: 260 }, { items: items(120, 60), offset: 120, total: 260 });
    expect(placed.items[120].ratingKey).toBe('1120');
    expect(isPlaceholder(placed.items[119])).toBe(true);
    expect(placed.items).toHaveLength(260);
  });

  it('ne demande que les pages qui manquent autour d’un rang', () => {
    const loaded = { items: extendTo(items(0, 60), 260), total: 260 };
    expect(missingPages(loaded, 0, 60)).toEqual([]);
    expect(missingPages(loaded, 130, 60)).toEqual([60, 120]);
    expect(missingPages(loaded, 259, 60)).toEqual([180, 240]);
  });

  it('ne change que l’état de lecture de l’élément relu', () => {
    const list = items(0, 3);
    expect(withWatchState(list, { ...list[1] })).toBe(list);
    expect(withWatchState(list, { ...list[1], ratingKey: 'autre', viewCount: 1 })).toBe(list);
    const next = withWatchState(list, { ...list[1], viewCount: 1, title: 'Autre titre' });
    expect(next[1]).toMatchObject({ viewCount: 1, title: list[1].title });
    expect(next[0]).toBe(list[0]);
  });
});

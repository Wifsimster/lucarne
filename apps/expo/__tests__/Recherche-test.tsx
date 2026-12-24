import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import {
  PlexHttpError,
  SEARCH_DEBOUNCE_MS,
  SEARCH_LIMIT,
  SEARCH_SKELETON_MS,
  SEARCH_TIMEOUT_MS,
  parseSearchHubs,
  type PlexItem,
  type PlexSearchResults,
  type PlexServerApi,
} from '@lucarne/plex';
import { AccessibilityProvider, AppNavigator, PlexProvider, colors } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { cardHeight } from '@lucarne/shared-ui/src/components/MediaCard';
import { layout, space, typeScale } from '@lucarne/shared-ui/src/theme';
import { SEARCH_LONG_TITLE, searchWorst } from '@lucarne/shared-ui/src/dev/donnees';
import { useBackAction as useBackActionKepler } from '@lucarne/shared-ui/src/hooks/useBackAction.kepler';
import { PlexProvider as Provider, usePlex } from '@lucarne/shared-ui/src/plex/PlexProvider';
import {
  RECENT_SEARCHES_KEY,
  addRecent,
  parseRecent,
  useRecentSearches,
} from '@lucarne/shared-ui/src/plex/recentSearches';
import {
  NO_RESULTS,
  announceOf,
  useSearch,
  type SearchActions,
  type SearchState,
} from '@lucarne/shared-ui/src/plex/useSearch';
import { SearchView, type SearchHandle } from '@lucarne/shared-ui/src/screens/SearchScreen';
import { expectMicroCopyOf } from '../test-support/microCopy';
import { searchFixture } from '../test-support/searchFixtures';
import { SupportedKeys, expectFocused, isFocused, press, pressAll, times } from '../test-support/remote';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

const { Right, Left, Up, Down, Enter, Back } = SupportedKeys;

const item = (key: number, type: 'movie' | 'show', title: string, year: number | null = 2020): PlexItem => ({
  ratingKey: String(key),
  type,
  title,
  year,
  summary: '',
  duration: null,
  viewOffset: null,
  viewCount: 0,
  thumb: `/library/metadata/${key}/thumb/1`,
  art: null,
  genre: null,
  contentRating: null,
  index: null,
  parentIndex: null,
  parentRatingKey: null,
  parentTitle: null,
  parentThumb: null,
  grandparentRatingKey: null,
  grandparentTitle: null,
  grandparentThumb: null,
  grandparentArt: null,
  leafCount: null,
  viewedLeafCount: null,
  childCount: null,
  media: [],
});

const results = (movies: string[], shows: string[] = [], more = false): PlexSearchResults => ({
  movies: movies.map((title, index) => item(100 + index, 'movie', title)),
  shows: shows.map((title, index) => item(200 + index, 'show', title)),
  moreMovies: more,
  moreShows: false,
});

interface Pending {
  query: string;
  signal?: AbortSignal;
  resolve: (value: PlexSearchResults) => void;
  reject: (error: unknown) => void;
}

function fakeApi() {
  const calls: Pending[] = [];
  const api = {
    search: jest.fn(
      (query: string, signal?: AbortSignal) =>
        new Promise<PlexSearchResults>((resolve, reject) => {
          calls.push({ query, signal, resolve, reject });
        }),
    ),
  } as unknown as PlexServerApi;
  return { api, calls };
}

const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const settle = async (action: () => void) => {
  await act(async () => {
    action();
  });
};

describe('useSearch', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = () => {
    const { api, calls } = fakeApi();
    const onUnauthorized = jest.fn();
    const view = renderHook<SearchActions, { value: string }>(
      ({ value }) => useSearch(api, value, { onUnauthorized }),
      {
        initialProps: { value: '' },
      },
    );
    const type = (value: string) => view.rerender({ value });
    return { ...view, api, calls, type, onUnauthorized };
  };

  it('trois lettres en moins de 300 ms donnent une seule requête, une lettre aucune', () => {
    const { type, calls, result } = setup();
    type('e');
    tick(100);
    type('et');
    tick(100);
    type('ete');
    tick(SEARCH_DEBOUNCE_MS - 1);
    expect(calls).toHaveLength(0);
    tick(1);
    expect(calls.map((c) => c.query)).toEqual(['ete']);

    const alone = setup();
    alone.type('e');
    tick(5000);
    expect(alone.calls).toHaveLength(0);
    expect(alone.result.current.status).toBe('idle');
    expect(result.current.status).toBe('loading');
  });

  it('retire les espaces de bord et ne cherche pas sous 2 caractères utiles', () => {
    const { type, calls } = setup();
    type('  e  ');
    tick(2000);
    expect(calls).toHaveLength(0);
    type('  Été   Indien ');
    tick(SEARCH_DEBOUNCE_MS);
    expect(calls.map((c) => c.query)).toEqual(['Été Indien']);
  });

  it('réponse périmée : « et » lente puis « ete » rapide, seule « ete » s’affiche et « et » reçoit un abort', async () => {
    const { type, calls, result } = setup();
    type('et');
    tick(SEARCH_DEBOUNCE_MS);
    tick(1000);
    type('ete');
    expect(calls[0].signal?.aborted).toBe(true);
    tick(SEARCH_DEBOUNCE_MS);
    expect(calls.map((c) => c.query)).toEqual(['et', 'ete']);
    await settle(() => calls[1].resolve(results(['Été indien'])));
    await settle(() => calls[0].resolve(results(['Et alors', 'Et demain'])));
    expect(result.current.status).toBe('results');
    expect(result.current.results.movies.map((m) => m.title)).toEqual(['Été indien']);
    expect(result.current.announce).toBe('1 film');
  });

  it('ne laisse pas une erreur d’une requête périmée écraser la réponse suivante', async () => {
    const { type, calls, result } = setup();
    type('et');
    tick(SEARCH_DEBOUNCE_MS);
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[1].resolve(results(['Été indien'])));
    await settle(() => calls[0].reject(new PlexHttpError(500)));
    expect(result.current.status).toBe('results');
  });

  it('aucun résultat : état none et annonce', async () => {
    const { type, calls, result } = setup();
    type('zqxw');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[0].resolve(results([])));
    expect(result.current.status).toBe('none');
    expect(result.current.query).toBe('zqxw');
    expect(result.current.announce).toBe('Aucun résultat');
  });

  it('serveur lent : squelettes à 400 ms, erreur à 8 s avec abort', async () => {
    const { type, calls, result } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    tick(SEARCH_SKELETON_MS - 1);
    expect(result.current).toMatchObject({ status: 'loading', slow: false });
    tick(1);
    expect(result.current).toMatchObject({ status: 'loading', slow: true });
    tick(SEARCH_TIMEOUT_MS - SEARCH_SKELETON_MS);
    expect(result.current).toMatchObject({ status: 'error', error: 'timeout' });
    expect(calls[0].signal?.aborted).toBe(true);
    await settle(() => calls[0].resolve(results(['Trop tard'])));
    expect(result.current.status).toBe('error');
  });

  it('avec des résultats déjà affichés, ils restent à 400 ms et seul le compteur change', async () => {
    const { type, calls, result } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[0].resolve(results(['Été indien'])));
    type('etes');
    tick(SEARCH_DEBOUNCE_MS);
    expect(result.current).toMatchObject({ status: 'results', pending: true, slow: false });
    tick(SEARCH_SKELETON_MS);
    expect(result.current).toMatchObject({ status: 'results', pending: true, slow: true });
    expect(result.current.results.movies).toHaveLength(1);
    await settle(() => calls[1].resolve(results(['Étés', 'Été indien'])));
    expect(result.current).toMatchObject({ status: 'results', pending: false, slow: false });
    expect(result.current.results.movies).toHaveLength(2);
  });

  it.each([
    ['500', new PlexHttpError(500), 'server'],
    ['réseau coupé', new TypeError('réseau coupé'), 'network'],
    ['401', new PlexHttpError(401), 'unauthorized'],
  ])('erreur %s, puis Réessayer qui réussit', async (_name, error, kind) => {
    const { type, calls, result, onUnauthorized } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[0].reject(error));
    expect(result.current).toMatchObject({ status: 'error', error: kind });
    expect(onUnauthorized).toHaveBeenCalledTimes(kind === 'unauthorized' ? 1 : 0);
    act(() => result.current.retry());
    tick(SEARCH_DEBOUNCE_MS);
    expect(calls).toHaveLength(2);
    await settle(() => calls[1].resolve(results(['Été indien'])));
    expect(result.current.status).toBe('results');
  });

  it('cache : la même recherche dans la minute ne rappelle pas le serveur, après 61 s une seule requête', async () => {
    const { type, calls, result } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[0].resolve(results(['Été indien'])));
    type('et');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[1].resolve(results(['Et alors'])));
    type('ete');
    expect(result.current.status).toBe('results');
    expect(result.current.results.movies[0].title).toBe('Été indien');
    tick(SEARCH_DEBOUNCE_MS * 2);
    expect(calls).toHaveLength(2);

    tick(61000);
    act(() => result.current.revalidate());
    expect(calls).toHaveLength(3);
    expect(result.current.status).toBe('results');
    act(() => result.current.revalidate());
    expect(calls).toHaveLength(3);
  });

  it('revalidate sans cache périmé ne fait rien', async () => {
    const { type, calls, result } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    await settle(() => calls[0].resolve(results(['Été indien'])));
    tick(30000);
    act(() => result.current.revalidate());
    expect(calls).toHaveLength(1);
  });

  it('garde au plus 10 recherches en cache', async () => {
    const { type, calls, result } = setup();
    for (let i = 0; i < 12; i += 1) {
      type(`ab${i}`);
      tick(SEARCH_DEBOUNCE_MS);
      await settle(() => calls[i].resolve(results([`Film ${i}`])));
    }
    type('ab0');
    tick(SEARCH_DEBOUNCE_MS);
    expect(calls).toHaveLength(13);
    expect(result.current.status).toBe('results');
    type('ab11');
    expect(calls).toHaveLength(13);
  });

  it('vider le champ revient à l’état vide et annule la requête', () => {
    const { type, calls, result } = setup();
    type('ete');
    tick(SEARCH_DEBOUNCE_MS);
    type('');
    expect(calls[0].signal?.aborted).toBe(true);
    expect(result.current.status).toBe('idle');
  });

  it('annonce les films et les séries', () => {
    expect(announceOf({ status: 'results', results: results(['a', 'b'], ['c']) })).toBe('2 films, 1 série');
    expect(announceOf({ status: 'idle', results: NO_RESULTS })).toBe('');
  });
});

describe('recherches récentes', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      data,
      storage: {
        getItem: async (key: string) => data.get(key) ?? null,
        setItem: async (key: string, value: string) => void data.set(key, value),
        removeItem: async (key: string) => void data.delete(key),
      },
    };
  };

  it('garde les 3 dernières, la plus récente en haut, sans doublon par casse ni accent', () => {
    let list: string[] = [];
    for (const query of ['un', 'deux', 'été', 'trois', 'Ete', 'quatre']) list = addRecent(list, query);
    expect(list).toEqual(['quatre', 'Ete', 'trois']);
    expect(addRecent(['ete'], 'été')).toEqual(['été']);
    expect(addRecent(['a'], '   ')).toEqual(['a']);
  });

  it('lit une valeur stockée abîmée sans planter', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('pas du json')).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent('["a", 3, "", "b", "c", "d"]')).toEqual(['a', 'b', 'c']);
  });

  it('écrit dans AsyncStorage, recharge au lancement et s’efface par « Effacer l’historique »', async () => {
    const { storage, data } = memory();
    const first = renderHook(() => useRecentSearches(storage));
    await act(async () => first.result.current.add('ete'));
    await act(async () => first.result.current.add('vent'));
    expect(data.get(RECENT_SEARCHES_KEY)).toBe('["vent","ete"]');
    first.unmount();

    const second = renderHook(() => useRecentSearches(storage));
    await waitFor(() => expect(second.result.current.recents).toEqual(['vent', 'ete']));
    await act(async () => second.result.current.add('été'));
    expect(second.result.current.recents).toEqual(['été', 'vent']);
    await act(async () => second.result.current.clear());
    expect(second.result.current.recents).toEqual([]);
    expect(data.has(RECENT_SEARCHES_KEY)).toBe(false);
  });

  it('Se déconnecter les efface', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, '["ete"]');
    const view = renderHook(() => usePlex(), { wrapper: Provider });
    await waitFor(() => expect(view.result.current.status).toBe('out'));
    await act(async () => view.result.current.signOut());
    expect(await AsyncStorage.getItem(RECENT_SEARCHES_KEY)).toBeNull();
  });
});

const wrap = (node: React.ReactElement) => (
  <AccessibilityProvider system={{ reduceMotion: async () => false, highContrast: async () => false }}>
    <PlexProvider>
      <SpatialNavigationRoot>{node}</SpatialNavigationRoot>
    </PlexProvider>
  </AccessibilityProvider>
);

const state = (overrides: Partial<SearchState> = {}): SearchState => {
  const merged: SearchState = {
    status: 'idle',
    query: '',
    results: NO_RESULTS,
    pending: false,
    slow: false,
    error: null,
    announce: '',
    ...overrides,
  };
  return { ...merged, announce: announceOf(merged) };
};

interface ViewOptions {
  value?: string;
  search?: SearchState;
  recents?: string[];
  recent?: PlexItem[];
  control?: React.Ref<SearchHandle>;
}

const handlers = () => ({
  onChange: jest.fn(),
  onPickRecent: jest.fn(),
  onClearHistory: jest.fn(),
  onOpen: jest.fn(),
  onRetry: jest.fn(),
});

async function renderView(options: ViewOptions = {}, h = handlers()) {
  const view = render(
    wrap(
      <SearchView
        value={options.value ?? ''}
        search={options.search ?? state()}
        recents={options.recents ?? []}
        recent={options.recent ?? []}
        serverName="Maison"
        control={options.control}
        {...h}
      />,
    ),
  );
  await act(async () => {});
  return { ...view, h };
}

const NEW = [item(300, 'movie', 'Les Tilleuls'), item(301, 'movie', 'Vent d’ouest')];

const shownStrings = (): string[] => {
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
};

describe('écran de recherche : états', () => {
  it('champ vide : focus sur A, aide, 3 récentes dans l’ordre, Effacer l’historique et Ajoutés récemment', async () => {
    const { h } = await renderView({ recents: ['été indien', 'vent', 'minuit passé'], recent: NEW });
    expectFocused('A');
    expect(screen.getByText(copy.search.placeholder)).toBeTruthy();
    expect(screen.getByRole('header', { name: copy.search.recent })).toBeTruthy();
    expect(['recent-0', 'recent-1', 'recent-2'].map((id) => screen.getByTestId(id).props.accessibilityLabel)).toEqual([
      'été indien',
      'vent',
      'minuit passé',
    ]);
    expect(screen.getByRole('header', { name: copy.rows.recent })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.search.clearHistory })).toBeTruthy();
    expect(h.onChange).not.toHaveBeenCalled();
    expectMicroCopyOf(shownStrings());
  });

  it('sans historique, la liste et son titre ne sont pas affichés', async () => {
    await renderView({ recent: NEW });
    expect(screen.queryByRole('header', { name: copy.search.recent })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.search.clearHistory })).toBeNull();
    expect(screen.getByRole('header', { name: copy.rows.recent })).toBeTruthy();
  });

  it('OK sur une récente remplit le champ, le focus reste sur la ligne ; Effacer l’historique est appelé', async () => {
    const { h } = await renderView({ recents: ['vent', 'ete'] });
    pressAll(times(Right, 6));
    expect(isFocused('vent')).toBe(true);
    press(Enter);
    expect(h.onPickRecent).toHaveBeenCalledWith('vent');
    expect(isFocused('vent')).toBe(true);
    pressAll([Down, Down]);
    press(Enter);
    expect(h.onClearHistory).toHaveBeenCalledTimes(1);
  });

  it('résultats : Films puis Séries avec leur nombre, une rangée vide n’est pas affichée', async () => {
    await renderView({
      value: 'ete',
      search: state({
        status: 'results',
        query: 'ete',
        results: results(['Été indien'], ['L’Été des Tilleuls', 'Vent'], false),
      }),
    });
    expect(screen.getByRole('header', { name: copy.search.movies })).toBeTruthy();
    expect(screen.getByText('1 résultat')).toBeTruthy();
    expect(screen.getByRole('header', { name: copy.search.shows })).toBeTruthy();
    expect(screen.getByText('2 résultats')).toBeTruthy();
    expect(screen.getByTestId('search-announce').props.children).toBe('1 film, 2 séries');
    expect(screen.getByTestId('search-announce').props.accessibilityLiveRegion).toBe('polite');
    expectFocused('A');
    expectMicroCopyOf(shownStrings());
  });

  it('une rangée sans résultat disparaît', async () => {
    await renderView({
      value: 'ete',
      search: state({ status: 'results', query: 'ete', results: results([], ['Vent']) }),
    });
    expect(screen.queryByRole('header', { name: copy.search.movies })).toBeNull();
    expect(screen.getByRole('header', { name: copy.search.shows })).toBeTruthy();
  });

  it('200 résultats reçus : 24 cartes par rangée au plus, « plus de 24 résultats », une fenêtre de rendu', async () => {
    const movies = Array.from({ length: 200 }, (_, i) => ({
      ratingKey: String(i + 1),
      type: 'movie',
      title: `Film ${i}`,
      year: 1900 + i,
    }));
    const shows = Array.from({ length: 200 }, (_, i) => ({
      ratingKey: String(1000 + i),
      type: 'show',
      title: `Série ${i}`,
    }));
    const parsed = parseSearchHubs({
      MediaContainer: {
        Hub: [
          { type: 'movie', Metadata: movies },
          { type: 'show', Metadata: shows },
        ],
      },
    });
    expect(parsed.movies).toHaveLength(SEARCH_LIMIT);
    await renderView({ value: 'film', search: state({ status: 'results', query: 'film', results: parsed }) });
    expect(screen.getAllByText('plus de 24 résultats')).toHaveLength(2);
    const rendered = screen.queryAllByTestId(/^row-search-(movies|shows)-\d+$/);
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.length).toBeLessThanOrEqual(2 * SEARCH_LIMIT);
  });

  it('aucun résultat : message avec la saisie entre guillemets, Ajoutés récemment, focus sur le clavier', async () => {
    await renderView({ value: 'zqxw', search: state({ status: 'none', query: 'zqxw' }), recent: NEW });
    expect(screen.getByRole('header', { name: 'Aucun résultat pour « zqxw »' })).toBeTruthy();
    expect(screen.getByText(copy.search.noneHint)).toBeTruthy();
    expect(screen.getByText(copy.search.noneScope('Maison'))).toBeTruthy();
    expect(screen.getByRole('header', { name: copy.rows.recent })).toBeTruthy();
    expectFocused('A');
    expectMicroCopyOf(shownStrings());
  });

  it('chargement lent : cartes de chargement ; avant 400 ms rien ; avec résultats, le compteur dit Recherche…', async () => {
    const view = await renderView({ value: 'ete', search: state({ status: 'loading', query: 'ete', pending: true }) });
    expect(screen.queryByTestId('search-loading')).toBeNull();
    view.rerender(
      wrap(
        <SearchView
          value="ete"
          search={state({ status: 'loading', query: 'ete', pending: true, slow: true })}
          recents={[]}
          recent={[]}
          serverName="Maison"
          {...view.h}
        />,
      ),
    );
    expect(screen.getByTestId('search-loading').props.accessibilityLabel).toBe(copy.loading);
    view.rerender(
      wrap(
        <SearchView
          value="etes"
          search={state({
            status: 'results',
            query: 'etes',
            results: results(['Été indien']),
            pending: true,
            slow: true,
          })}
          recents={[]}
          recent={[]}
          serverName="Maison"
          {...view.h}
        />,
      ),
    );
    expect(screen.getByText(copy.search.loading)).toBeTruthy();
    expect(screen.getByRole('header', { name: copy.search.movies })).toBeTruthy();
    expect(screen.queryByTestId('search-loading')).toBeNull();
  });

  it('erreur : message sans code technique, focus resté sur le clavier, Réessayer par la flèche droite', async () => {
    const { h } = await renderView({ value: 'ete', search: state({ status: 'error', query: 'ete', error: 'server' }) });
    expect(screen.getByRole('header', { name: copy.connexion.serverDown.title })).toBeTruthy();
    expectFocused('A');
    pressAll(times(Right, 6));
    expectFocused(copy.connexion.retry);
    press(Enter);
    expect(h.onRetry).toHaveBeenCalledTimes(1);
    for (const s of shownStrings()) expect(s).not.toMatch(/\b(5\d\d|401|HTTP|Error)\b/);
    expectMicroCopyOf(shownStrings());
  });

  it('flèche droite du clavier : première carte ; flèche gauche : retour à la touche quittée', async () => {
    await renderView({
      value: 'ete',
      search: state({ status: 'results', query: 'ete', results: results(['Été indien', 'Les Étés'], ['Vent']) }),
    });
    pressAll([...times(Down, 2), ...times(Right, 5)]);
    expectFocused('R');
    press(Right);
    expect(within(screen.getByTestId('row-search-movies-0')).queryByTestId('focus-lift')).not.toBeNull();
    press(Right);
    expect(within(screen.getByTestId('row-search-movies-1')).queryByTestId('focus-lift')).not.toBeNull();
    pressAll([Left, Left]);
    expectFocused('R');
  });

  it('un résultat ouvert par OK appelle onOpen avec la fiche', async () => {
    const { h } = await renderView({
      value: 'ete',
      search: state({ status: 'results', query: 'ete', results: results(['Été indien']) }),
    });
    pressAll(times(Right, 6));
    press(Enter);
    expect(h.onOpen).toHaveBeenCalledWith(expect.objectContaining({ ratingKey: '100', title: 'Été indien' }));
  });
});

describe('écran de recherche : pire cas (break-ui)', () => {
  const worst = () => searchWorst(() => null);

  it('titre de plus de 80 caractères : une ligne coupée par une ellipse, nom lu entier, carte à la même taille', async () => {
    expect(SEARCH_LONG_TITLE.length).toBeGreaterThanOrEqual(80);
    await renderView({ value: 'ete', search: state({ status: 'results', query: 'ete', results: worst() }) });
    const card = screen.getByTestId('row-search-movies-0');
    expect(card.props.accessibilityLabel).toContain(SEARCH_LONG_TITLE);
    const caption = within(card).getByText(SEARCH_LONG_TITLE);
    expect(caption.props.numberOfLines).toBe(1);
    const second = within(screen.getByTestId('row-search-movies-3')).getByText('M');
    expect(StyleSheet.flatten(second.props.style).height).toBe(StyleSheet.flatten(caption.props.style).height);
  });

  it('sans année, sans vignette, caractères non latins, une lettre, même titre dans Films et Séries', async () => {
    await renderView({ value: 'ete', search: state({ status: 'results', query: 'ete', results: worst() }) });
    const column = within(screen.getByTestId('search-results'));
    for (const title of ['Sans année ni vignette', '千と千尋の神隠し', 'M', 'Привет, мир']) {
      expect(column.getByText(title)).toBeTruthy();
    }
    expect(column.getAllByText('Été indien')).toHaveLength(2);
    expect(screen.getByRole('header', { name: copy.search.movies })).toBeTruthy();
    expect(screen.getByRole('header', { name: copy.search.shows })).toBeTruthy();
    expectFocused('A');
  });

  it('un requête de 60 caractères tient dans le champ et les résultats nuls', async () => {
    const long = 'a'.repeat(60);
    await renderView({ value: long, search: state({ status: 'none', query: long }) });
    expect(screen.getByTestId('search-value').props.numberOfLines).toBe(1);
    expect(screen.getByRole('header', { name: `Aucun résultat pour « ${long} »` })).toBeTruthy();
  });
});

describe('écran de recherche : filtres vus', () => {
  const seen = (key: number, type: 'movie' | 'show', title: string): PlexItem => ({
    ...item(key, type, title),
    viewCount: type === 'movie' ? 2 : 0,
    leafCount: type === 'show' ? 10 : null,
    viewedLeafCount: type === 'show' ? 10 : null,
  });
  const partial = (key: number, title: string): PlexItem => ({
    ...item(key, 'show', title),
    leafCount: 10,
    viewedLeafCount: 4,
  });
  const results = {
    movies: [seen(1, 'movie', 'Film vu'), item(2, 'movie', 'Film neuf')],
    shows: [seen(3, 'show', 'Série finie'), partial(4, 'Série en cours'), item(5, 'show', 'Série neuve')],
    moreMovies: false,
    moreShows: false,
  };
  const results$ = state({ status: 'results', query: 'film', results });

  it('Non vus : films sans lecture et séries avec des épisodes restants ; Vus : l’inverse ; Tous : tout', async () => {
    const onWatched = jest.fn();
    const view = await renderView({ value: 'film', search: results$ }, { ...handlers(), onWatched } as never);
    expect(screen.getByTestId('search-filter-all')).toBeTruthy();
    for (const value of ['all', 'unwatched', 'watched'] as const)
      expect(screen.getByTestId(`search-filter-${value}`).props.accessibilityLabel).toBe(
        copy.search.watchedLabel[value],
      );
    expect(shownStrings().join('|')).not.toMatch(/Films (non )?vus|Tous les films/);
    expect(screen.getAllByText('2 résultats')).toHaveLength(1);
    expect(screen.getAllByText('3 résultats')).toHaveLength(1);
    view.unmount();

    for (const [watched, films, series] of [
      ['unwatched', ['Film neuf'], ['Série en cours', 'Série neuve']],
      ['watched', ['Film vu'], ['Série finie']],
    ] as const) {
      const { unmount } = render(
        wrap(
          <SearchView
            value="film"
            search={results$}
            recents={[]}
            recent={[]}
            serverName="Maison"
            watched={watched}
            onWatched={onWatched}
            {...handlers()}
          />,
        ),
      );
      await act(async () => {});
      const labels = screen.getAllByTestId(/^row-search-(movies|shows)-\d+$/).map((n) => n.props.accessibilityLabel);
      for (const title of [...films, ...series]) expect(labels.some((l: string) => l.includes(title))).toBe(true);
      expect(labels).toHaveLength(films.length + series.length);
      expect(screen.getByTestId('search-announce').props.children).toBe(
        copy.search.announce(films.length, series.length),
      );
      unmount();
    }
  });

  it('un filtre actif garde l’indication « plus de » quand le hub avait davantage', async () => {
    await renderView(
      { value: 'film', search: state({ status: 'results', query: 'film', results: { ...results, moreMovies: true } }) },
      { ...handlers(), watched: 'unwatched' } as never,
    );
    expect(screen.getByText('plus d’un résultat')).toBeTruthy();
  });

  it('un filtre actif avec 2 résultats et davantage dans le hub : « plus de 2 résultats »', async () => {
    const two = [item(2, 'movie', 'Film neuf'), item(6, 'movie', 'Autre film neuf'), seen(1, 'movie', 'Film vu')];
    await renderView(
      {
        value: 'film',
        search: state({ status: 'results', query: 'film', results: { ...results, movies: two, moreMovies: true } }),
      },
      { ...handlers(), watched: 'unwatched' } as never,
    );
    expect(screen.getByText('plus de 2 résultats')).toBeTruthy();
  });

  it('un filtre sans résultat garde les pastilles et dit Aucun résultat avec ce filtre', async () => {
    const onWatched = jest.fn();
    const only = state({
      status: 'results',
      query: 'film',
      results: { ...results, movies: [item(2, 'movie', 'Film neuf')], shows: [] },
    });
    render(
      wrap(
        <SearchView
          value="film"
          search={only}
          recents={[]}
          recent={[]}
          serverName="Maison"
          watched="watched"
          onWatched={onWatched}
          {...handlers()}
        />,
      ),
    );
    await act(async () => {});
    expect(screen.getByText(copy.search.noneFiltered)).toBeTruthy();
    expect(screen.getByTestId('search-filter-watched')).toBeTruthy();
    await pressAll(times(SupportedKeys.Down, 7));
    expect(isFocused('Tous')).toBe(true);
    press(SupportedKeys.Right);
    press(SupportedKeys.Right);
    press(SupportedKeys.Enter);
    await act(async () => {});
    expect(onWatched).not.toHaveBeenCalled();
    press(SupportedKeys.Left);
    press(SupportedKeys.Enter);
    await act(async () => {});
    expect(onWatched).toHaveBeenCalledWith('unwatched');
  });
});

describe('Retour', () => {
  it('zone : clavier au départ, résultats après la flèche droite, puis retour au clavier à la même touche', async () => {
    const control = React.createRef<SearchHandle>();
    await renderView({
      value: 'ete',
      search: state({ status: 'results', query: 'ete', results: results(['Été indien']) }),
      control,
    });
    expect(control.current?.zone()).toBe('keyboard');
    pressAll([...times(Down, 1), ...times(Right, 5), Right]);
    expect(control.current?.zone()).toBe('results');
    act(() => control.current?.focusKeyboard());
    expectFocused('L');
    expect(control.current?.zone()).toBe('keyboard');
  });

  it('useBackAction passe par BackHandler sur Vega', () => {
    const remove = jest.fn();
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove }));
    const handler = jest.fn(() => true);
    const view = renderHook(() => useBackActionKepler(handler));
    expect(spy).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    const listener = spy.mock.calls[0][1] as () => boolean;
    expect(listener()).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

const LIVE = 'https://192-0-2-10.aaaa1111.plex.direct:32400';
const SERVER_TOKEN = 'jeton-serveur-nas-factice';
const ACCOUNT_TOKEN = 'jeton-compte-factice';

const session = {
  token: ACCOUNT_TOKEN,
  server: { id: 'serveur-nas', name: 'NAS', uri: LIVE, accessToken: SERVER_TOKEN },
};

interface Server {
  searchCalls: string[];
  detailCalls: string[];
  secrets: string[];
}

type SearchReply = { status?: number; body?: unknown };

function installServer(search: (query: string) => SearchReply, plexTv = 200): Server {
  const server: Server = { searchCalls: [], detailCalls: [], secrets: [] };
  const read = (name: string): unknown =>
    JSON.parse(
      jest
        .requireActual('fs')
        .readFileSync(
          jest.requireActual('path').join(__dirname, '../../../packages/plex/test/fixtures', `${name}.json`),
          'utf8',
        ),
    );
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const reply = (status: number, body: unknown = {}) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    if (url.startsWith('https://plex.tv/api/v2/resources')) {
      if (plexTv !== 200) return reply(plexTv);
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
    const parsed = new URL(url);
    server.secrets.push(url);
    const path = parsed.pathname;
    if (path === '/identity') return reply(200);
    if (path === '/hubs/search') {
      const query = parsed.searchParams.get('query') ?? '';
      server.searchCalls.push(query);
      const answer = search(query);
      return reply(answer.status ?? 200, answer.body);
    }
    if (path === '/hubs/continueWatching') return reply(200, read('hub-continue-watching'));
    if (path === '/hubs/home/onDeck') return reply(200, read('hub-on-deck'));
    if (path === '/library/recentlyAdded') return reply(200, read('recently-added'));
    if (path === '/library/sections') return reply(200, read('library-sections'));
    if (/^\/library\/metadata\/\d+$/.test(path)) {
      server.detailCalls.push(path);
      return reply(200, read('metadata-movie'));
    }
    return reply(404);
  }) as jest.Mock;
  return server;
}

async function start() {
  await AsyncStorage.setItem('lucarne.plex.session', JSON.stringify(session));
  await AsyncStorage.setItem('lucarne.plex.clientId', '11111111-2222-4333-8444-555555555555');
  render(<AppNavigator />);
  await screen.findByTestId('home-screen', {}, { timeout: 4000 });
}

const pressAsync = (key: SupportedKeys) => act(async () => void press(key));

const choiceFocused = (name: string): boolean => {
  type Node = ReturnType<typeof screen.getByRole>;
  const walk = (node: Node): boolean =>
    StyleSheet.flatten(node.props?.style)?.backgroundColor === colors.focusFill ||
    node.children.some((child: unknown) => typeof child !== 'string' && walk(child as Node));
  return walk(screen.getByRole('button', { name }));
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

async function typeWord(word: string, from = 'A') {
  let position = ALPHABET.indexOf(from);
  for (const letter of word.toUpperCase()) {
    const target = ALPHABET.indexOf(letter);
    const dr = Math.floor(target / 6) - Math.floor(position / 6);
    const dc = (target % 6) - (position % 6);
    for (let i = 0; i < Math.abs(dr); i += 1) await pressAsync(dr > 0 ? Down : Up);
    for (let i = 0; i < Math.abs(dc); i += 1) await pressAsync(dc > 0 ? Right : Left);
    await pressAsync(Enter);
    position = target;
  }
  return ALPHABET[position];
}

async function openSearchTab() {
  await screen.findByRole('header', { name: 'Reprendre' });
  await pressAsync(Up);
  await waitFor(() => expect(choiceFocused('Accueil')).toBe(true));
  await pressAsync(Right);
  await pressAsync(Right);
  await pressAsync(Right);
  expect(choiceFocused('Recherche')).toBe(true);
  await pressAsync(Enter);
  await screen.findByTestId('search-field');
}

const filmsSeries = () => ({ body: searchFixture('filmsSeries') });

describe('parcours à la télécommande', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('de l’accueil à une fiche film et retour : mêmes résultats, même carte, aucune nouvelle requête', async () => {
    const server = installServer(filmsSeries);
    await start();
    await openSearchTab();
    expectFocused('A');
    expect(screen.getByRole('button', { name: copy.tabs.search }).props.accessibilityState.selected).toBe(true);

    const last = await typeWord('ete');
    expect(last).toBe('E');
    expect(screen.getByTestId('search-value').props.children).toBe('ete');
    expect(await screen.findByRole('header', { name: copy.search.movies }, { timeout: 3000 })).toBeTruthy();
    expect(server.searchCalls).toEqual(['ete']);
    expect(screen.getByText('3 résultats')).toBeTruthy();
    expect(screen.getByText('2 résultats')).toBeTruthy();
    expectFocused('E');

    await pressAsync(Right);
    await pressAsync(Right);
    await waitFor(() =>
      expect(within(screen.getByTestId('row-search-movies-0')).queryByTestId('focus-lift')).not.toBeNull(),
    );
    await pressAsync(Right);
    await pressAsync(Enter);
    await waitFor(() => expect(server.detailCalls.length).toBeGreaterThan(0));
    expect(await AsyncStorage.getItem(RECENT_SEARCHES_KEY)).toBe('["ete"]');

    await pressAsync(Back);
    await screen.findByTestId('search-field');
    expect(screen.getByTestId('search-value').props.children).toBe('ete');
    await waitFor(() =>
      expect(within(screen.getByTestId('row-search-movies-1')).queryByTestId('focus-lift')).not.toBeNull(),
    );
    expect(screen.getAllByTestId('focus-lift')).toHaveLength(1);
    expect(server.searchCalls).toEqual(['ete']);
    for (const url of server.secrets) expect(url).not.toContain(SERVER_TOKEN);
  });

  it('Retour : résultats, puis clavier à la même touche, puis onglet Recherche, puis Accueil', async () => {
    installServer(filmsSeries);
    await start();
    await openSearchTab();
    await typeWord('ete');
    await screen.findByRole('header', { name: copy.search.movies }, { timeout: 3000 });
    await pressAsync(Right);
    await pressAsync(Right);
    await pressAsync(Back);
    expectFocused('F');
    await pressAsync(Back);
    await waitFor(() => expect(choiceFocused('Recherche')).toBe(true));
    expect(screen.getByTestId('search-field')).toBeTruthy();
    await pressAsync(Back);
    await waitFor(() => expect(screen.queryByTestId('search-field')).toBeNull());
    expect(screen.getByRole('header', { name: 'Reprendre' })).toBeTruthy();
  });

  it('zéro résultat : message, Ajoutés récemment, focus sur le clavier ; un 404 de Plex aussi', async () => {
    for (const reply of [() => ({ body: searchFixture('empty') }), () => ({ status: 404 })]) {
      const server = installServer(reply);
      await start();
      await openSearchTab();
      await typeWord('zq');
      expect(await screen.findByRole('header', { name: 'Aucun résultat pour « zq »' }, { timeout: 3000 })).toBeTruthy();
      expect(screen.getByRole('header', { name: copy.rows.recent })).toBeTruthy();
      expectFocused('Q');
      expect(server.searchCalls).toEqual(['zq']);
      screen.unmount();
      await AsyncStorage.clear();
    }
  });

  it('serveur en erreur : message et Réessayer qui réussit', async () => {
    let up = false;
    const server = installServer(() => (up ? filmsSeries() : { status: 500 }));
    await start();
    await openSearchTab();
    await typeWord('ete');
    expect(
      await screen.findByRole('header', { name: copy.connexion.serverDown.title }, { timeout: 3000 }),
    ).toBeTruthy();
    up = true;
    await pressAsync(Right);
    await pressAsync(Right);
    expectFocused(copy.connexion.retry);
    await pressAsync(Enter);
    expect(await screen.findByRole('header', { name: copy.search.movies }, { timeout: 4000 })).toBeTruthy();
    expect(server.searchCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('401 : retour à la connexion', async () => {
    installServer(() => ({ status: 401 }));
    await start();
    await openSearchTab();
    await typeWord('ete');
    expect(await screen.findByRole('header', { name: 'Relier lucarne à Plex' }, { timeout: 4000 })).toBeTruthy();
    expect(await AsyncStorage.getItem('lucarne.plex.session')).toBeNull();
  });
});

describe('recherche : tenue des rangées de résultats dans l’écran', () => {
  const OVERLAP = layout.focusInset * 2;
  const rowHeight = layout.rowGap - OVERLAP + typeScale.rowTitle.lineHeight + cardHeight('poster', 1) + OVERLAP;

  it('films et séries tiennent sous la barre du haut, dans la zone sûre du bas', () => {
    const topBar = space.xxl + space.xl;
    const available = layout.screen.height - layout.safeArea.y - topBar;
    expect(2 * rowHeight).toBeLessThanOrEqual(available);
  });

  it('les pastilles Tous / Non vus / Vus sont sous le clavier, hors de la colonne des résultats', async () => {
    const results = {
      movies: [item(1, 'movie', 'Film')],
      shows: [item(2, 'show', 'Série')],
      moreMovies: false,
      moreShows: false,
    };
    await renderView({ value: 'film', search: state({ status: 'results', query: 'film', results }) }, {
      ...handlers(),
      onWatched: jest.fn(),
    } as never);
    const inResults = within(screen.getByTestId('search-results'));
    for (const value of ['all', 'unwatched', 'watched'] as const) {
      expect(screen.getByTestId(`search-filter-${value}`)).toBeTruthy();
      expect(inResults.queryByTestId(`search-filter-${value}`)).toBeNull();
    }
  });
});

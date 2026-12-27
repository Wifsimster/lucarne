import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ChoiceButton from '../components/ChoiceButton';
import { SpatialNavigationNode, SpatialNavigationView } from 'react-tv-space-navigation';
import { SEARCH_LIMIT, type PlexItem } from '@lucarne/plex';
import FocusablePressable from '../components/FocusablePressable';
import { SearchIcon } from '../components/icons';
import MediaRow, { ROW_OVERLAP } from '../components/MediaRow';
import RecentRow from '../components/RecentRow';
import SearchKeyboard from '../components/SearchKeyboard';
import { SkeletonRow } from '../components/Skeletons';
import { copy } from '../copy';
import { filterByWatched, WATCHED_FILTERS, type WatchedFilter } from '../plex/libraryFilters';
import { useRecentSearches } from '../plex/recentSearches';
import { usePlex } from '../plex/PlexProvider';
import { currentItems, useWatchMarks } from '../plex/watchMarks';
import { useSearch, type SearchState } from '../plex/useSearch';
import { useServerResource } from '../plex/useServerResource';
import { colors, layout, radius, space, textStyle, ux } from '../theme';

const { key: KEY, columns: COLUMNS } = layout.search;
const KEYBOARD_WIDTH = COLUMNS * KEY.width + (COLUMNS - 1) * KEY.gap;
const FIELD_ICON = 32;
const CURSOR_WIDTH = 3;
const CURSOR_GAP = 4;
const CURSOR_RADIUS = 1.5;
const ANNOUNCE_SIZE = 1;
const FIELD_BORDER = 2;
const SKELETON_CARDS = 5;
const COUNT_ROWS = 2;
const RESULT_TITLE_LINES = 1;

export type SearchZone = 'keyboard' | 'results' | null;

export interface SearchHandle {
  zone: () => SearchZone;
  focusKeyboard: () => void;
  blur: () => void;
}

interface SearchFieldProps {
  value: string;
}

function SearchField({ value }: SearchFieldProps) {
  return (
    <View
      accessible
      accessibilityLabel={copy.search.field}
      accessibilityValue={{ text: value === '' ? copy.search.placeholder : value }}
      style={styles.field}
      testID="search-field">
      <SearchIcon size={FIELD_ICON} color={colors.textMuted} />
      {value === '' ? (
        <>
          <View style={styles.cursor} />
          <Text numberOfLines={1} style={styles.placeholder}>
            {copy.search.placeholder}
          </Text>
        </>
      ) : (
        <>
          <View style={styles.typedBox}>
            <Text numberOfLines={1} style={styles.typed} testID="search-value">
              {value}
            </Text>
            <View style={styles.cursor} />
          </View>
        </>
      )}
    </View>
  );
}

export interface SearchViewProps {
  value: string;
  onChange: (value: string) => void;
  search: SearchState;
  recents: readonly string[];
  recent: readonly PlexItem[];
  serverName: string;
  onPickRecent: (text: string) => void;
  onClearHistory: () => void;
  onOpen: (item: PlexItem) => void;
  onRetry: () => void;
  watched?: WatchedFilter;
  onWatched?: (watched: WatchedFilter) => void;
  active?: boolean;
  control?: React.Ref<SearchHandle>;
  defaultToken?: string;
}

export function SearchView({
  value,
  onChange,
  search,
  recents,
  recent,
  serverName,
  onPickRecent,
  onClearHistory,
  onOpen,
  onRetry,
  watched = 'all',
  onWatched,
  active = true,
  control,
  defaultToken,
}: SearchViewProps) {
  const zone = useRef<SearchZone>(null);
  const [focusKey, setFocusKey] = useState(0);
  useImperativeHandle(
    control,
    () => ({
      zone: () => zone.current,
      focusKeyboard: () => setFocusKey((count) => count + 1),
      blur: () => void (zone.current = null),
    }),
    [],
  );
  const enter = useCallback((next: SearchZone) => () => void (zone.current = next), []);
  const leave = useCallback(
    (previous: SearchZone) => () => {
      if (zone.current === previous) zone.current = null;
    },
    [],
  );
  const toKeyboard = useRef({ enter: enter('keyboard'), leave: leave('keyboard') }).current;
  const toResults = useRef({ enter: enter('results'), leave: leave('results') }).current;

  const announce =
    search.status === 'results' && watched !== 'all'
      ? copy.search.announce(
          filterByWatched(search.results.movies, watched).length,
          filterByWatched(search.results.shows, watched).length,
        )
      : search.announce;

  const recentRow = recent.length > 0 && (
    <MediaRow
      title={copy.rows.recent}
      items={recent}
      variant="poster"
      onSelect={onOpen}
      inset={0}
      titleLines={RESULT_TITLE_LINES}
      testID="row-search-recent"
    />
  );

  return (
    <SpatialNavigationView direction="horizontal" style={styles.root}>
      <SpatialNavigationNode orientation="vertical" onActive={toKeyboard.enter} onInactive={toKeyboard.leave}>
        <View style={styles.left}>
          <SearchField value={value} />
          <View style={styles.keyboard}>
            <SearchKeyboard
              value={value}
              onChange={onChange}
              focusKey={focusKey}
              active={active}
              defaultToken={defaultToken}
            />
          </View>
          {search.status === 'results' && onWatched ? <WatchedFilters watched={watched} onWatched={onWatched} /> : null}
        </View>
      </SpatialNavigationNode>
      <SpatialNavigationNode orientation="vertical" onActive={toResults.enter} onInactive={toResults.leave}>
        <View style={styles.right} testID="search-results">
          <Text accessibilityLiveRegion="polite" style={styles.announce} testID="search-announce">
            {announce}
          </Text>
          <ResultsColumn
            search={search}
            recents={recents}
            serverName={serverName}
            recentRow={recentRow}
            onPickRecent={onPickRecent}
            onClearHistory={onClearHistory}
            onOpen={onOpen}
            onRetry={onRetry}
            watched={watched}
          />
        </View>
      </SpatialNavigationNode>
    </SpatialNavigationView>
  );
}

interface WatchedFiltersProps {
  watched: WatchedFilter;
  onWatched: (watched: WatchedFilter) => void;
}

function WatchedFilters({ watched, onWatched }: WatchedFiltersProps) {
  return (
    <SpatialNavigationView direction="horizontal" style={styles.filters}>
      {WATCHED_FILTERS.map((value) => (
        <ChoiceButton
          key={value}
          variant="chip"
          text={copy.library.watched.chip[value]}
          accessibilityLabel={copy.search.watchedLabel[value]}
          selected={watched === value}
          toggle
          onSelect={() => {
            if (watched !== value) onWatched(value);
          }}
          testID={`search-filter-${value}`}
        />
      ))}
    </SpatialNavigationView>
  );
}

interface ResultsColumnProps {
  search: SearchState;
  recents: readonly string[];
  serverName: string;
  recentRow: React.ReactNode;
  onPickRecent: (text: string) => void;
  onClearHistory: () => void;
  onOpen: (item: PlexItem) => void;
  onRetry: () => void;
  watched: WatchedFilter;
}

function ResultsColumn({
  search,
  recents,
  serverName,
  recentRow,
  onPickRecent,
  onClearHistory,
  onOpen,
  onRetry,
  watched,
}: ResultsColumnProps) {
  if (search.status === 'idle') {
    return (
      <View testID="search-idle">
        {recents.length > 0 && (
          <View>
            <Text style={styles.heading} accessibilityRole="header">
              {copy.search.recent}
            </Text>
            <SpatialNavigationView direction="vertical" style={styles.recentList}>
              {recents.map((text, index) => (
                <RecentRow key={text} text={text} onSelect={onPickRecent} testID={`recent-${index}`} />
              ))}
              <View style={styles.clear}>
                <FocusablePressable
                  text={copy.search.clearHistory}
                  onSelect={onClearHistory}
                  testID="search-clear-history"
                />
              </View>
            </SpatialNavigationView>
          </View>
        )}
        <View style={recents.length > 0 ? styles.beforeRow : undefined}>{recentRow}</View>
      </View>
    );
  }
  if (search.status === 'loading') {
    if (!search.slow) return <View testID="search-waiting" />;
    return (
      <View accessible accessibilityLabel={copy.loading} accessibilityRole="progressbar" testID="search-loading">
        {Array.from({ length: COUNT_ROWS }, (_, index) => (
          <SkeletonRow key={index} variant="poster" inset={0} count={SKELETON_CARDS} titleLines={RESULT_TITLE_LINES} />
        ))}
      </View>
    );
  }
  if (search.status === 'none') {
    return (
      <View testID="search-none">
        <View style={styles.message}>
          <Text style={styles.noneTitle} numberOfLines={2} accessibilityRole="header">
            {copy.search.none(search.query)}
          </Text>
          <Text style={styles.body}>{copy.search.noneHint}</Text>
          <Text style={styles.body}>{copy.search.noneScope(serverName)}</Text>
        </View>
        <View style={styles.beforeRow}>{recentRow}</View>
      </View>
    );
  }
  if (search.status === 'error') {
    return (
      <View style={styles.message} testID="search-error">
        <Text style={styles.noneTitle} accessibilityRole="header">
          {copy.connexion.serverDown.title}
        </Text>
        <Text style={styles.body}>{copy.connexion.serverDown.body}</Text>
        <SpatialNavigationView direction="horizontal" style={styles.retry}>
          <FocusablePressable text={copy.connexion.retry} onSelect={onRetry} testID="search-retry" />
        </SpatialNavigationView>
      </View>
    );
  }
  const { moreMovies, moreShows } = search.results;
  const movies = filterByWatched(search.results.movies, watched);
  const shows = filterByWatched(search.results.shows, watched);
  const count = (shown: number, more: boolean) =>
    search.pending && search.slow ? copy.search.loading : copy.search.count(shown, more);
  return (
    <View testID="search-rows">
      {movies.length === 0 && shows.length === 0 && (
        <View style={styles.message} testID="search-none-filtered">
          <Text style={styles.body}>{copy.search.noneFiltered}</Text>
        </View>
      )}
      {movies.length > 0 && (
        <MediaRow
          key={`movies|${search.query}|${watched}`}
          title={copy.search.movies}
          count={count(movies.length, moreMovies)}
          items={movies.slice(0, SEARCH_LIMIT)}
          variant="poster"
          onSelect={onOpen}
          inset={0}
          titleLines={RESULT_TITLE_LINES}
          virtualized={false}
          testID="row-search-movies"
        />
      )}
      {shows.length > 0 && (
        <MediaRow
          key={`shows|${search.query}|${watched}`}
          title={copy.search.shows}
          count={count(shows.length, moreShows)}
          items={shows.slice(0, SEARCH_LIMIT)}
          variant="poster"
          onSelect={onOpen}
          inset={0}
          titleLines={RESULT_TITLE_LINES}
          virtualized={false}
          testID="row-search-shows"
        />
      )}
    </View>
  );
}

interface SearchContentProps {
  value: string;
  onChange: (value: string) => void;
  onOpen: (item: PlexItem) => void;
  watched?: WatchedFilter;
  onWatched?: (watched: WatchedFilter) => void;
  active?: boolean;
  control?: React.Ref<SearchHandle>;
}

const NO_ITEMS: PlexItem[] = [];

export default function SearchContent({
  value,
  onChange,
  onOpen,
  watched,
  onWatched,
  active = true,
  control,
}: SearchContentProps) {
  const { api, session, refresh, signOut } = usePlex();
  const onUnauthorized = useCallback(() => void signOut(), [signOut]);
  const search = useSearch(api, value, { onUnauthorized });
  const { recents, add, clear } = useRecentSearches();
  const { resource } = useServerResource(useCallback((server: NonNullable<typeof api>) => server.recentlyAdded(), []));
  const marks = useWatchMarks();
  const loadedRecent = resource.status === 'ready' ? resource.data : NO_ITEMS;
  const recent = useMemo(
    () => currentItems(loadedRecent),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loadedRecent, marks, active],
  );
  const { results } = search;
  const shown = useMemo(
    () => ({ ...results, movies: currentItems(results.movies), shows: currentItems(results.shows) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results, marks, active],
  );

  const wasActive = useRef(active);
  const { revalidate } = search;
  useEffect(() => {
    if (active && !wasActive.current) revalidate();
    wasActive.current = active;
  }, [active, revalidate]);

  const open = useCallback(
    (item: PlexItem) => {
      add(search.query);
      onOpen(item);
    },
    [add, search.query, onOpen],
  );
  const retry = useCallback(() => {
    void refresh().then(search.retry);
  }, [refresh, search.retry]);

  return (
    <SearchView
      value={value}
      onChange={onChange}
      search={{ ...search, results: shown }}
      recents={recents}
      recent={recent}
      serverName={session?.server.name ?? ''}
      onPickRecent={onChange}
      onClearHistory={clear}
      onOpen={open}
      onRetry={retry}
      watched={watched}
      onWatched={onWatched}
      active={active}
      control={control}
    />
  );
}

const styles = StyleSheet.create({
  filters: {
    flexDirection: 'row',
    gap: ux(space.sm),
    paddingTop: ux(space.md),
  },
  root: {
    flex: 1,
    paddingLeft: ux(layout.content.x),
  },
  left: {
    width: ux(KEYBOARD_WIDTH),
  },
  keyboard: {
    marginTop: ux(space.md),
  },
  field: {
    width: ux(KEYBOARD_WIDTH),
    height: ux(layout.search.fieldHeight),
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.md),
    paddingHorizontal: ux(space.lg - FIELD_BORDER),
    borderRadius: ux(radius.lg),
    borderWidth: ux(FIELD_BORDER),
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cursor: {
    width: ux(CURSOR_WIDTH),
    height: ux(layout.search.fieldHeight - space.lg),
    borderRadius: ux(CURSOR_RADIUS),
    backgroundColor: colors.accent,
  },
  typedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(CURSOR_GAP),
    flexShrink: 1,
  },
  typed: {
    ...textStyle('label'),
    color: colors.text,
    flexShrink: 1,
  },
  placeholder: {
    ...textStyle('label'),
    color: colors.textMuted,
    flexShrink: 1,
  },
  right: {
    flex: 1,
    marginLeft: ux(layout.search.gap),
  },
  announce: {
    position: 'absolute',
    opacity: 0,
    width: ux(ANNOUNCE_SIZE),
    height: ux(ANNOUNCE_SIZE),
  },
  heading: {
    ...textStyle('rowTitle'),
    color: colors.text,
    marginTop: ux(space.xs),
    marginBottom: ux(space.md),
  },
  recentList: {
    gap: ux(space.xs),
  },
  clear: {
    alignItems: 'flex-start',
    marginTop: ux(space.xs),
  },
  beforeRow: {
    marginTop: ux(ROW_OVERLAP),
  },
  message: {
    paddingTop: ux(space.md),
    gap: ux(space.md),
    alignItems: 'flex-start',
  },
  noneTitle: {
    ...textStyle('title'),
    color: colors.text,
  },
  body: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
  retry: {
    marginTop: ux(space.sm),
  },
});

import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { PlexItem, PlexLibraryKind } from '@lucarne/plex';
import Backdrop from '../components/Backdrop';
import LibrarySheet, { type BrowseColumn } from '../components/LibrarySheet';
import SheetPresence from '../components/SheetPresence';
import TopBar, { type Tab, type TopBarHandle } from '../components/TopBar';
import { useBackAction } from '../hooks/useBackAction';
import { playParams } from '../navigation/playParams';
import type { RootStackParamList } from '../navigation/types';
import { NO_FILTERS, type LibraryFilters, type WatchedFilter } from '../plex/libraryFilters';
import { rememberItem } from '../plex/knownItems';
import { currentItem } from '../plex/watchMarks';
import { usePlex } from '../plex/PlexProvider';
import { useGenres } from '../plex/useGenres';
import { colors } from '../theme';
import HomeContent from './HomeContent';
import LibraryContent, { type BorderDirection } from './LibraryContent';
import SearchContent, { type SearchHandle } from './SearchScreen';

export interface HomeBackdropState {
  path: string | null;
  dim: boolean;
}

const NO_BACKDROP: HomeBackdropState = { path: null, dim: false };

interface MainViewProps {
  tab: Tab;
  onTab: (tab: Tab) => void;
  onSignOut: () => void;
  onSettings?: () => void;
  isActive?: boolean;
  focusSelectedTab?: boolean;
  onBorder?: (direction: BorderDirection) => void;
  topBar?: React.Ref<TopBarHandle>;
  onFocusTab?: () => void;
  backdrop?: HomeBackdropState;
  children: React.ReactNode;
}

export function MainView({
  tab,
  onTab,
  onSignOut,
  onSettings,
  isActive = true,
  focusSelectedTab = false,
  onBorder,
  topBar,
  onFocusTab,
  backdrop,
  children,
}: MainViewProps) {
  return (
    <SpatialNavigationRoot key={tab} isActive={isActive} onDirectionHandledWithoutMovement={onBorder}>
      <View style={styles.screen} testID="home-screen">
        {tab === 'home' && backdrop && <Backdrop path={backdrop.path} dim={backdrop.dim} />}
        <SpatialNavigationView direction="vertical" style={styles.content}>
          <TopBar
            ref={topBar}
            onFocusTab={onFocusTab}
            tab={tab}
            onTab={onTab}
            onSignOut={onSignOut}
            onSettings={onSettings}
            focusSelectedTab={focusSelectedTab}
          />
          <View style={styles.content}>{children}</View>
        </SpatialNavigationView>
      </View>
    </SpatialNavigationRoot>
  );
}

interface BrowseSheetProps {
  kind: PlexLibraryKind;
  column: BrowseColumn;
  filters: LibraryFilters;
  onFilters: (filters: LibraryFilters) => void;
  onClose: () => void;
  active?: boolean;
}

function BrowseSheet({ kind, column, filters, onFilters, onClose, active }: BrowseSheetProps) {
  const genres = useGenres(kind);
  return (
    <LibrarySheet
      filters={filters}
      genres={genres}
      column={column}
      onGenre={(genre) => {
        if (genre?.name !== filters.genre?.name) onFilters({ ...filters, genre });
        onClose();
      }}
      onSort={(sort) => {
        if (sort !== (filters.sort ?? 'title')) onFilters({ ...filters, sort });
        onClose();
      }}
      onClose={onClose}
      active={active}
    />
  );
}

type HomeNavigation = NativeStackNavigationProp<RootStackParamList, 'Home'>;

export default function HomeScreen() {
  const { signOut } = usePlex();
  const navigation = useNavigation<HomeNavigation>();
  const isFocused = useIsFocused();
  const [tab, setTab] = useState<Tab>('home');
  const border = useRef<((direction: BorderDirection) => void) | null>(null);
  const onBorder = useCallback((direction: BorderDirection) => border.current?.(direction), []);
  const [movieFilters, setMovieFilters] = useState<LibraryFilters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState<LibraryFilters>(NO_FILTERS);
  const [browsing, setBrowsing] = useState<BrowseColumn | null>(null);
  const closeBrowse = useCallback(() => setBrowsing(null), []);
  const [barFocus, setBarFocus] = useState<Tab | null>(null);
  const onFocusable = useCallback((focusable: boolean) => setBarFocus(focusable ? null : tab), [tab]);
  const onSignOut = useCallback(() => void signOut(), [signOut]);
  const onSettings = useCallback(() => navigation.navigate('Settings'), [navigation]);
  const open = useCallback(
    (item: PlexItem) => {
      rememberItem(item);
      navigation.navigate('Detail', { ratingKey: item.ratingKey });
    },
    [navigation],
  );

  const play = useCallback(
    (item: PlexItem) => {
      if (item.type !== 'movie' && item.type !== 'episode') {
        open(item);
        return;
      }
      navigation.navigate('Player', playParams(currentItem(item), false));
    },
    [navigation, open],
  );

  const [searchValue, setSearchValue] = useState('');
  const [searchWatched, setSearchWatched] = useState<WatchedFilter>('all');
  const searchControl = useRef<SearchHandle>(null);
  const topBar = useRef<TopBarHandle>(null);

  const [backdrop, setBackdrop] = useState<HomeBackdropState>(NO_BACKDROP);
  const onBackdrop = useCallback(
    (path: string | null, dim: boolean) =>
      setBackdrop((previous) => (previous.path === path && previous.dim === dim ? previous : { path, dim })),
    [],
  );

  const leaveSearch = useCallback(() => searchControl.current?.blur(), []);

  const back = useCallback(() => {
    if (tab === 'search') {
      const zone = searchControl.current?.zone();
      if (zone === 'results') {
        searchControl.current?.focusKeyboard();
        return true;
      }
      if (zone === 'keyboard') {
        topBar.current?.focusTab('search');
        return true;
      }
    }
    setTab('home');
    return true;
  }, [tab]);
  useBackAction(back, isFocused && tab !== 'home');

  const browsed = tab === 'shows' ? 'show' : 'movie';

  return (
    <View style={styles.content}>
      <MainView
        tab={tab}
        onTab={setTab}
        onSignOut={onSignOut}
        onSettings={onSettings}
        isActive={isFocused && browsing === null}
        topBar={topBar}
        onFocusTab={leaveSearch}
        focusSelectedTab={barFocus === tab}
        backdrop={backdrop}
        onBorder={onBorder}>
        {tab === 'home' && (
          <HomeContent
            onOpen={open}
            onPlay={play}
            onChangeServer={onSignOut}
            onFocusable={onFocusable}
            onBackdrop={onBackdrop}
            isFocused={isFocused}
          />
        )}
        {tab === 'movies' && (
          <LibraryContent
            kind="movie"
            onOpen={open}
            onChangeServer={onSignOut}
            onFocusable={onFocusable}
            borderRef={border}
            filters={movieFilters}
            onFilters={setMovieFilters}
            onBrowse={setBrowsing}
            isFocused={isFocused}
          />
        )}
        {tab === 'shows' && (
          <LibraryContent
            kind="show"
            onOpen={open}
            onChangeServer={onSignOut}
            onFocusable={onFocusable}
            borderRef={border}
            filters={showFilters}
            onFilters={setShowFilters}
            onBrowse={setBrowsing}
            isFocused={isFocused}
          />
        )}
        {tab === 'search' && (
          <SearchContent
            value={searchValue}
            onChange={setSearchValue}
            watched={searchWatched}
            onWatched={setSearchWatched}
            onOpen={open}
            active={isFocused}
            control={searchControl}
          />
        )}
      </MainView>
      <SheetPresence>
        {browsing !== null && (
          <BrowseSheet
            kind={browsed}
            column={browsing}
            filters={browsed === 'show' ? showFilters : movieFilters}
            onFilters={browsed === 'show' ? setShowFilters : setMovieFilters}
            onClose={closeBrowse}
          />
        )}
      </SheetPresence>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
  },
});

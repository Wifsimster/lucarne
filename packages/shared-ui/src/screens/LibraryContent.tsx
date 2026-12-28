import React, {
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type ComponentProps,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  DefaultFocus,
  Directions,
  SpatialNavigationRoot,
  SpatialNavigationView,
  SpatialNavigationVirtualizedGrid,
  type SpatialNavigationNodeRef,
} from 'react-tv-space-navigation';
import { letterAt, type LetterStart, type PlexItem, type PlexLibraryKind } from '@lucarne/plex';
import ChoiceButton from '../components/ChoiceButton';
import FadeIn from '../components/FadeIn';
import { FocusGroup } from '../components/FocusGroup';
import LetterRail from '../components/LetterRail';
import type { BrowseColumn } from '../components/LibrarySheet';
import MediaCard, { cardHeight } from '../components/MediaCard';
import { SkeletonGrid } from '../components/Skeletons';
import StateMessage from '../components/StateMessage';
import { copy } from '../copy';
import { emptyFilteredLabel, libraryCountLabel, sortLetter } from '../format';
import { useLetterHint } from '../hooks/useLetterHint';
import { useLetterJump, type GridHandle } from '../hooks/useLetterJump';
import LetterIndicator from '../components/LetterIndicator';
import { filtersActive, serverFilter, WATCHED_FILTERS, type LibraryFilters } from '../plex/libraryFilters';
import { isPlaceholder } from '../plex/placeholder';
import { logMove } from '../utils/navLog';
import { useLibrary, type LibraryState } from '../plex/useLibrary';
import { currentItems, useWatchMarks } from '../plex/watchMarks';
import { card, colors, layout, motion, space, textStyle, typeScale, ux } from '../theme';
import { useScrollDuration } from '../utils/scrollMotion';

export const GRID_COLUMNS = Math.floor(
  (layout.content.width + card.poster.gap) / (card.poster.width + card.poster.gap),
);

const END_REACHED_ROWS = 3;
const RENDERED_ROWS = 2;
const ROW_STEP = ux(cardHeight('poster') + layout.focusInset);

export type BorderDirection = Parameters<
  NonNullable<ComponentProps<typeof SpatialNavigationRoot>['onDirectionHandledWithoutMovement']>
>[0];

export const wrapTarget = (index: number | null, direction: BorderDirection, count: number): number | null => {
  if (index === null) return null;
  const target = direction === Directions.RIGHT ? index + 1 : direction === Directions.LEFT ? index - 1 : index;
  return target === index || target < 0 || target >= count ? null : target;
};

interface LibraryContentViewProps {
  kind: PlexLibraryKind;
  state: LibraryState;
  onOpen: (item: PlexItem) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onChangeServer: () => void;
  borderRef?: MutableRefObject<((direction: BorderDirection) => void) | null>;
  filters?: LibraryFilters;
  onFilters?: (filters: LibraryFilters) => void;
  onBrowse?: (column: BrowseColumn) => void;
  letters?: readonly LetterStart[];
  onJump?: (index: number) => void;
  onNear?: (index: number) => void;
}

const NO_LETTERS: readonly LetterStart[] = [];

export function LibraryContentView({
  kind,
  state,
  onOpen,
  onLoadMore,
  onRetry,
  onChangeServer,
  borderRef,
  filters,
  onFilters,
  onBrowse,
  letters = NO_LETTERS,
  onJump,
  onNear,
}: LibraryContentViewProps) {
  const cards = useRef(new Map<number, SpatialNavigationNodeRef>());
  const items = state.status === 'ready' ? state.items : null;
  const focused = useRef<number | null>(null);
  const lastFocus = useRef<number | null>(null);
  const focusedRow = useRef<number | null>(null);
  const startedLoading = useRef(state.status === 'loading');
  const hint = useLetterHint();
  const showHint = hint.show;
  const jump = useLetterJump({
    letters,
    columns: GRID_COLUMNS,
    cards,
    scrollDuration: useScrollDuration(motion.gridScroll),
    onJump,
    onLetter: showHint,
  });
  const { redirect } = jump;
  const letterOf = useRef<(index: number) => string | null>(() => null);
  letterOf.current = (index) => {
    if (letters.length > 0) return letterAt(letters, index);
    const item = items?.[index];
    return item && (filters?.sort ?? 'title') === 'title' ? sortLetter(item) : null;
  };
  const holdChip = useRef(false);
  const focusChip = useCallback(() => {
    focusedRow.current = null;
    redirect(null);
  }, [redirect]);
  const open = useCallback(
    (item: PlexItem) => {
      if (!isPlaceholder(item)) onOpen(item);
    },
    [onOpen],
  );
  const chooseFilters = useCallback(
    (next: LibraryFilters) => {
      holdChip.current = true;
      focusedRow.current = null;
      onFilters?.(next);
    },
    [onFilters],
  );
  useEffect(() => {
    if (!items) focusedRow.current = null;
  }, [items]);
  const count = items ? items.length : 0;
  const countLabel = state.status === 'ready' ? libraryCountLabel(kind, state.total, filters) : null;

  useEffect(() => {
    if (!borderRef) return undefined;
    const ref = borderRef;
    ref.current = (direction) => {
      const target = wrapTarget(focused.current, direction, count);
      if (target === null) return;
      try {
        cards.current.get(target)?.focus();
      } catch {
        return;
      }
    };
    return () => {
      ref.current = null;
    };
  }, [borderRef, count]);

  const renderCard = useCallback(
    ({ item, index }: { item: PlexItem; index: number }) => {
      const node = (
        <MediaCard
          item={item}
          variant="poster"
          onSelect={open}
          onFocus={() => {
            if (redirect(index)) return;
            logMove(lastFocus.current, index, GRID_COLUMNS);
            lastFocus.current = index;
            holdChip.current = false;
            focused.current = index;
            const row = Math.floor(index / GRID_COLUMNS);
            const previous = focusedRow.current;
            focusedRow.current = row;
            if (previous !== null && previous !== row) showHint(letterOf.current(index));
            onNear?.(index);
          }}
          onBlur={() => {
            if (focused.current === index) focused.current = null;
          }}
          focusRef={(node) => {
            if (node) cards.current.set(index, node);
            else cards.current.delete(index);
          }}
          testID={`library-card-${index}`}
        />
      );
      return index === 0 && !holdChip.current ? <DefaultFocus>{node}</DefaultFocus> : node;
    },
    [open, showHint, redirect, onNear],
  );

  const filtered = filters !== undefined && onFilters !== undefined;
  const active = filters !== undefined && filtersActive(filters);
  const shell =
    filtered && (state.status === 'loading' || (state.status === 'ready' && (state.items.length > 0 || active)));

  if (!shell) {
    if (state.status === 'loading') return <SkeletonGrid />;
    if (state.status === 'error') {
      return (
        <StateMessage
          testID="server-down"
          title={copy.connexion.serverDown.title}
          body={copy.connexion.serverDown.body}
          actions={[
            { label: copy.connexion.retry, onSelect: onRetry, testID: 'state-retry' },
            { label: copy.connexion.changeServer, onSelect: onChangeServer, testID: 'state-change-server' },
          ]}
        />
      );
    }
    if (state.status === 'missing') return <StateMessage testID="library-missing" body={copy.library.missing[kind]} />;
    if (state.items.length === 0) return <StateMessage testID="library-empty" body={copy.library.empty} />;
  }

  const ready = state.status === 'ready';
  const railed = ready && letters.length > 1;
  const empty = ready && state.items.length === 0;
  const sort = filters?.sort ?? 'title';
  const browse = (column: BrowseColumn) => {
    holdChip.current = true;
    onBrowse?.(column);
  };

  return (
    <View style={styles.grid} testID={ready && !empty ? 'library-grid' : 'library-shell'}>
      <SpatialNavigationView direction="horizontal" style={styles.grid}>
        <SpatialNavigationView direction="vertical" style={styles.grid}>
          <View style={styles.heading}>
            <Text style={styles.title} accessibilityRole="header">
              {kind === 'movie' ? copy.tabs.movies : copy.tabs.shows}
            </Text>
            {countLabel ? (
              <Text style={styles.count} testID="library-count">
                {countLabel}
              </Text>
            ) : null}
          </View>
          {shell && filters ? (
            <SpatialNavigationView direction="horizontal" style={styles.filters}>
              {WATCHED_FILTERS.map((watched) => (
                <ChoiceButton
                  key={watched}
                  variant="chip"
                  text={copy.library.watched.chip[watched]}
                  accessibilityLabel={copy.library.watched.label[kind][watched]}
                  selected={filters.watched === watched}
                  toggle
                  onSelect={() => {
                    if (filters.watched !== watched) chooseFilters({ ...filters, watched });
                  }}
                  onFocus={focusChip}
                  testID={`library-filter-${watched}`}
                />
              ))}
              {kind === 'movie' ? (
                <ChoiceButton
                  variant="chip"
                  text={copy.library.vf.chip}
                  accessibilityLabel={copy.library.vf.label}
                  selected={filters.vf}
                  toggle
                  onSelect={() => chooseFilters({ ...filters, vf: !filters.vf })}
                  onFocus={focusChip}
                  testID="library-filter-vf"
                />
              ) : null}
              {onBrowse ? (
                <>
                  <ChoiceButton
                    variant="chip"
                    text={filters.genre?.name ?? copy.library.browse.genre}
                    selected={Boolean(filters.genre)}
                    toggle
                    onSelect={() => browse('genre')}
                    onFocus={focusChip}
                    testID="library-browse-genre"
                  />
                  <ChoiceButton
                    variant="chip"
                    text={copy.library.browse.sortChip[sort]}
                    selected={sort !== 'title'}
                    toggle
                    onSelect={() => browse('sort')}
                    onFocus={focusChip}
                    testID="library-browse-sort"
                  />
                </>
              ) : null}
            </SpatialNavigationView>
          ) : null}
          {state.status === 'loading' ? (
            <SkeletonGrid />
          ) : empty && filters ? (
            <StateMessage testID="library-empty-filtered" body={emptyFilteredLabel(kind, filters)} />
          ) : (
            <FadeIn animate={startedLoading.current}>
              <FocusGroup>
                <View style={styles.clip} testID="library-grid-clip">
                  <SpatialNavigationVirtualizedGrid
                    ref={jump.grid as RefObject<GridHandle>}
                    data={items ?? []}
                    renderItem={renderCard}
                    numberOfColumns={GRID_COLUMNS}
                    itemHeight={ROW_STEP}
                    additionalRenderedRows={RENDERED_ROWS}
                    onEndReachedThresholdRowsNumber={END_REACHED_ROWS}
                    onEndReached={onLoadMore}
                    rowContainerStyle={styles.gridRow}
                    scrollDuration={jump.scrollDuration}
                    style={styles.grid}
                  />
                </View>
              </FocusGroup>
            </FadeIn>
          )}
        </SpatialNavigationView>
        {railed ? (
          <LetterRail
            letters={letters}
            current={jump.letter}
            onMove={jump.move}
            onFollow={jump.follow}
            onPick={jump.pick}
            onLeave={jump.leave}
          />
        ) : null}
      </SpatialNavigationView>
      <LetterIndicator letter={hint.letter} visible={hint.visible} besideRail={railed} />
    </View>
  );
}

interface LibraryContentProps {
  kind: PlexLibraryKind;
  onOpen: (item: PlexItem) => void;
  onChangeServer: () => void;
  onFocusable?: (focusable: boolean) => void;
  borderRef?: LibraryContentViewProps['borderRef'];
  filters?: LibraryFilters;
  onFilters?: (filters: LibraryFilters) => void;
  onBrowse?: (column: BrowseColumn) => void;
  isFocused?: boolean;
}

export const libraryFocusable = (state: LibraryState, filtersOn = false): boolean =>
  state.status === 'error' ||
  state.status === 'loading' ||
  (state.status === 'ready' && (state.items.length > 0 || filtersOn));

export default function LibraryContent({
  kind,
  onOpen,
  onChangeServer,
  onFocusable,
  borderRef,
  filters,
  onFilters,
  onBrowse,
  isFocused = true,
}: LibraryContentProps) {
  const active = filters !== undefined && filtersActive(filters);
  const { state, letters, loadMore, jumpTo, fillAround, refreshItem, retry } = useLibrary(
    kind,
    filters ? serverFilter(kind, filters) : undefined,
  );
  const opened = useRef<string | null>(null);
  const open = useCallback(
    (item: PlexItem) => {
      opened.current = item.ratingKey;
      onOpen(item);
    },
    [onOpen],
  );
  useEffect(() => {
    if (!isFocused || opened.current === null) return;
    refreshItem(opened.current);
    opened.current = null;
  }, [isFocused, refreshItem]);
  const focusable = libraryFocusable(state, active);
  const marks = useWatchMarks();
  const shown = useMemo<LibraryState>(
    () => (state.status === 'ready' ? { ...state, items: currentItems(state.items) } : state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, marks, isFocused],
  );
  useEffect(() => onFocusable?.(focusable), [onFocusable, focusable]);
  return (
    <LibraryContentView
      kind={kind}
      state={shown}
      onOpen={open}
      onLoadMore={loadMore}
      onRetry={retry}
      onChangeServer={onChangeServer}
      borderRef={borderRef}
      filters={filters}
      onFilters={onFilters}
      onBrowse={onBrowse}
      letters={letters}
      onJump={jumpTo}
      onNear={fillAround}
    />
  );
}

const styles = StyleSheet.create({
  grid: {
    flex: 1,
  },
  clip: {
    flex: 1,
    overflow: 'hidden',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    height: ux(typeScale.rowTitle.lineHeight),
    paddingLeft: ux(layout.content.x),
  },
  filters: {
    flexDirection: 'row',
    gap: ux(space.sm),
    paddingLeft: ux(layout.content.x),
    paddingTop: ux(space.xs),
  },
  title: {
    ...textStyle('rowTitle'),
    color: colors.text,
  },
  count: {
    ...textStyle('meta'),
    color: colors.textMuted,
    marginLeft: ux(space.sm),
  },
  gridRow: {
    paddingHorizontal: ux(layout.content.x),
    paddingTop: ux(layout.focusInset),
  },
});

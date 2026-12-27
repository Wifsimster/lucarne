import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { SpatialNavigationScrollView } from 'react-tv-space-navigation';
import type { PlexItem, PlexServerApi } from '@lucarne/plex';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import FadeIn from '../components/FadeIn';
import HomeHero, { HERO_HEIGHT } from '../components/HomeHero';
import MediaRow, { mediaRowHeight } from '../components/MediaRow';
import { TOP_BAR_BOTTOM } from '../components/TopBar';
import { SkeletonHome } from '../components/Skeletons';
import StateMessage from '../components/StateMessage';
import { copy } from '../copy';
import { backdropPath, type CardVariant } from '../format';
import { useHomeHero } from '../hooks/useHomeHero';
import { settledProgress, whenStopsSettled } from '../plex/playbackProgress';
import { currentItems, useWatchMarks } from '../plex/watchMarks';
import { useRevalidateOnFocus, useServerResource, type Resource } from '../plex/useServerResource';
import { colors, easing, layout, motion, textStyle, typeScale, ux } from '../theme';
import { useScrollDuration } from '../utils/scrollMotion';

const NATIVE_DRIVER = Platform.OS !== 'web';

export type HomeBackdrop = (path: string | null, dim: boolean) => void;

export interface HomeData {
  resume: PlexItem[];
  onDeck: PlexItem[];
  recent: PlexItem[];
}

export async function loadHome(api: PlexServerApi): Promise<HomeData> {
  const results = await Promise.allSettled([api.continueWatching(), api.onDeck(), api.recentlyAdded()]);
  if (results.every((result) => result.status === 'rejected')) throw new Error('Accueil indisponible');
  const rows = results.map((result) => (result.status === 'fulfilled' ? result.value : []));
  return { resume: rows[0], onDeck: rows[1], recent: rows[2] };
}

interface HomeContentViewProps {
  resource: Resource<HomeData>;
  onOpen: (item: PlexItem) => void;
  onPlay?: (item: PlexItem) => void;
  onRetry: () => void;
  onChangeServer: () => void;
  onBackdrop?: HomeBackdrop;
}

export const HOME_ROWS_OFFSET = layout.focusInset * 2 + typeScale.rowTitle.lineHeight;

const ROWS_VIEWPORT = layout.screen.height - TOP_BAR_BOTTOM;
const ROW_HEAD = layout.rowGap - layout.focusInset + typeScale.rowTitle.lineHeight;

export const homeRowVariants = (data: HomeData): CardVariant[] => {
  const variants: CardVariant[] = [];
  if (data.resume.length > 0) variants.push('resume');
  if (data.onDeck.length > 0) variants.push('landscape');
  if (data.recent.length > 0) variants.push('poster');
  return variants;
};

export const homeEndPadding = (variants: readonly CardVariant[]): number => {
  if (variants.length < 2) return 0;
  const [previous, last] = variants.slice(-2);
  const shown = HOME_ROWS_OFFSET - ROW_HEAD + mediaRowHeight(previous) + mediaRowHeight(last);
  return Math.max(0, ROWS_VIEWPORT - shown);
};

export const homeFocusable = (resource: Resource<HomeData>): boolean =>
  resource.status !== 'ready' ||
  resource.data.resume.length + resource.data.onDeck.length + resource.data.recent.length > 0;

export function HomeContentView({
  resource,
  onOpen,
  onPlay,
  onRetry,
  onChangeServer,
  onBackdrop,
}: HomeContentViewProps) {
  const startedLoading = useRef(resource.status === 'loading');
  if (resource.status === 'loading') return <SkeletonHome />;
  if (resource.status === 'error') {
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
  return (
    <FadeIn animate={startedLoading.current}>
      <HomeRows data={resource.data} onOpen={onOpen} onPlay={onPlay} onBackdrop={onBackdrop} />
    </FadeIn>
  );
}

interface HomeRowsProps {
  data: HomeData;
  onOpen: (item: PlexItem) => void;
  onPlay?: (item: PlexItem) => void;
  onBackdrop?: HomeBackdrop;
}

function HomeRows({ data, onOpen, onPlay, onBackdrop }: HomeRowsProps) {
  const { resume, onDeck, recent } = data;
  const { reduced } = useMotionPreference();
  const { target, raised, onFocusCard } = useHomeHero(data);
  const lift = useRef(new Animated.Value(raised ? 1 : 0)).current;
  const lifted = useRef(raised);
  const scrollDuration = useScrollDuration(motion.stackScroll);

  useEffect(() => {
    if (raised === lifted.current) return undefined;
    lifted.current = raised;
    const timing = Animated.timing(lift, {
      toValue: raised ? 1 : 0,
      duration: reduced ? motion.reduced.focusDurationMs : motion.panel.durationMs,
      easing: easing(motion.panel.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [raised, lift, reduced]);

  const art = target ? backdropPath(target.item) : null;
  useEffect(() => onBackdrop?.(art, raised), [onBackdrop, art, raised]);
  useEffect(() => () => onBackdrop?.(null, false), [onBackdrop]);

  const focusResume = useCallback((item: PlexItem) => onFocusCard('resume', item), [onFocusCard]);
  const focusOnDeck = useCallback((item: PlexItem) => onFocusCard('onDeck', item), [onFocusCard]);
  const focusRecent = useCallback((item: PlexItem) => onFocusCard('recent', item), [onFocusCard]);

  const variants = homeRowVariants(data).join(' ');
  const endPadding = useMemo(
    () => ({ paddingBottom: ux(homeEndPadding(variants === '' ? [] : (variants.split(' ') as CardVariant[]))) }),
    [variants],
  );
  const firstFilled = resume.length > 0 ? 'resume' : onDeck.length > 0 ? 'onDeck' : 'recent';
  const rows = (
    <SpatialNavigationScrollView
      offsetFromStart={ux(HOME_ROWS_OFFSET)}
      scrollDuration={scrollDuration}
      style={styles.scroll}
      contentContainerStyle={endPadding}
      testID="home-rows">
      {resume.length > 0 ? (
        <MediaRow
          title={copy.rows.resume}
          items={resume}
          variant="resume"
          onSelect={onPlay ?? onOpen}
          onLongSelect={onPlay && onOpen}
          count={onPlay && copy.holdHint}
          onFocusItem={focusResume}
          defaultFocus={firstFilled === 'resume'}
          testID="row-resume"
        />
      ) : (
        <View style={styles.empty} testID="row-resume-empty">
          <Text style={styles.emptyTitle} accessibilityRole="header">
            {copy.rows.resume}
          </Text>
          <Text style={styles.emptyBody}>{copy.home.nothingToResume}</Text>
        </View>
      )}
      {onDeck.length > 0 && (
        <MediaRow
          title={copy.rows.onDeck}
          items={onDeck}
          variant="landscape"
          onSelect={onPlay ?? onOpen}
          onLongSelect={onPlay && onOpen}
          count={onPlay && firstFilled === 'onDeck' ? copy.holdHint : undefined}
          onFocusItem={focusOnDeck}
          defaultFocus={firstFilled === 'onDeck'}
          testID="row-on-deck"
        />
      )}
      {recent.length > 0 && (
        <MediaRow
          title={copy.rows.recent}
          items={recent}
          variant="poster"
          onSelect={onOpen}
          onFocusItem={focusRecent}
          defaultFocus={firstFilled === 'recent'}
          testID="row-recent"
        />
      )}
    </SpatialNavigationScrollView>
  );

  if (target === null) return rows;

  const rise = lift.interpolate({ inputRange: [0, 1], outputRange: [ux(HERO_HEIGHT), 0] });
  const fade = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <View style={styles.scroll}>
      <Animated.View style={[styles.hero, { opacity: fade }]} pointerEvents="none">
        <HomeHero target={target} />
      </Animated.View>
      <Animated.View style={[styles.scroll, { transform: [{ translateY: rise }] }]} testID="home-rows-lift">
        {rows}
      </Animated.View>
    </View>
  );
}

interface HomeContentProps {
  onOpen: (item: PlexItem) => void;
  onPlay?: (item: PlexItem) => void;
  onChangeServer: () => void;
  onFocusable?: (focusable: boolean) => void;
  onBackdrop?: HomeBackdrop;
  isFocused?: boolean;
}

export default function HomeContent({
  onOpen,
  onPlay,
  onChangeServer,
  onFocusable,
  onBackdrop,
  isFocused = true,
}: HomeContentProps) {
  const load = useCallback(async (api: PlexServerApi) => {
    await whenStopsSettled();
    const forget = settledProgress();
    const data = await loadHome(api);
    forget();
    return data;
  }, []);
  const revalidate = useRevalidateOnFocus(isFocused);
  const { resource, retry } = useServerResource(load, revalidate);
  const marks = useWatchMarks();
  const shown = useMemo<Resource<HomeData>>(
    () =>
      resource.status === 'ready'
        ? {
            status: 'ready',
            data: {
              resume: currentItems(resource.data.resume),
              onDeck: currentItems(resource.data.onDeck),
              recent: currentItems(resource.data.recent),
            },
          }
        : resource,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resource, marks, isFocused],
  );
  const focusable = homeFocusable(resource);
  useEffect(() => onFocusable?.(focusable), [onFocusable, focusable]);
  return (
    <HomeContentView
      resource={shown}
      onOpen={onOpen}
      onPlay={onPlay}
      onRetry={retry}
      onChangeServer={onChangeServer}
      onBackdrop={onBackdrop}
    />
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  empty: {
    paddingLeft: ux(layout.content.x),
    paddingTop: ux(layout.focusInset),
    paddingBottom: ux(layout.focusInset),
    gap: ux(layout.rowTitleGap),
  },
  emptyTitle: {
    ...textStyle('rowTitle'),
    color: colors.text,
    height: ux(typeScale.rowTitle.lineHeight),
  },
  emptyBody: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
});

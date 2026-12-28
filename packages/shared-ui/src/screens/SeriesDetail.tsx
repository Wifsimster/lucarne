import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  DefaultFocus,
  SpatialNavigationRoot,
  SpatialNavigationView,
  type SpatialNavigationNodeRef,
} from 'react-tv-space-navigation';
import type { EpisodeRelease, PlexItem } from '@lucarne/plex';
import Backdrop from '../components/Backdrop';
import ChoiceButton from '../components/ChoiceButton';
import EpisodeRail, { EPISODE_RAIL_HEIGHT } from '../components/EpisodeRail';
import FocusablePressable from '../components/FocusablePressable';
import LanguageBadges from '../components/LanguageBadges';
import Material from '../components/Material';
import Rise from '../components/Rise';
import StateMessage from '../components/StateMessage';
import { copy } from '../copy';
import { episodeLabel, formatClock, qualityLabel, releaseLabel, resumeIndex } from '../format';
import { useBackAction } from '../hooks/useBackAction';
import { genreName } from '../plex/genres';
import { useLanguageBadges } from '../plex/useLanguageBadges';
import { isWatched } from '../plex/watched';
import type { Resource } from '../plex/useServerResource';
import { colors, heroTitleStyle, layout, motion, radius, space, textStyle, typeScale, ux } from '../theme';

const columns = (count: number): number => count * layout.grid.column + (count - 1) * layout.grid.gutter;

const TEXT_WIDTH = columns(layout.detail.textColumns);
const FACTS_WIDTH = columns(layout.detail.textColumns + 1);
const TITLE_LINES = 2;
const CHIPS_HEIGHT = layout.buttonHeight + space.sm;
const CHIPS_SCROLL_HEIGHT = CHIPS_HEIGHT + space.sm;
const PANEL_TOP = space.md;
const SUMMARY_HEIGHT = typeScale.meta.lineHeight;
const PANEL_HEIGHT = PANEL_TOP + CHIPS_HEIGHT + EPISODE_RAIL_HEIGHT + space.xs + SUMMARY_HEIGHT + layout.safeArea.y;
const PANEL_BLOCK_GAP = space.sm;
const CHIP_GLYPH_RATIO = 0.6;
const CHIP_LEADING = 1;

export const chipWidth = (label: string): number =>
  space.md * 2 + Math.ceil(label.length * typeScale.label.fontSize * CHIP_GLYPH_RATIO) + space.sm;

export const chipOffset = (labels: readonly string[], index: number): number =>
  labels.slice(0, Math.max(0, index - CHIP_LEADING)).reduce((sum, label) => sum + chipWidth(label), 0);

type Zone = 'top' | 'chips' | 'episodes';

interface SeriesViewProps {
  item: PlexItem;
  seasons: readonly PlexItem[];
  seasonKey: string | null;
  episodes: Resource<PlexItem[]>;
  resume?: PlexItem | null;
  pending?: boolean;
  onSeason: (ratingKey: string) => void;
  onSeasonFocus?: (ratingKey: string) => void;
  onEpisode: (item: PlexItem) => void;
  onBack: () => void;
  onRetryEpisodes: () => void;
  onPlay?: (item: PlexItem, fromStart: boolean) => void;
  onWatched?: (item: PlexItem, watched: boolean) => void;
  notice?: string | null;
  isActive?: boolean;
  release?: EpisodeRelease | null;
}

interface SeasonChipsProps {
  seasons: readonly PlexItem[];
  seasonKey: string | null;
  onSeason: (ratingKey: string) => void;
  onFocusSeason?: (ratingKey: string) => void;
  onEnter: () => boolean;
  nodes: React.MutableRefObject<Map<string, SpatialNavigationNodeRef | null>>;
}

function SeasonChips({ seasons, seasonKey, onSeason, onFocusSeason, onEnter, nodes }: SeasonChipsProps) {
  const scroller = useRef<ScrollView>(null);
  const labels = useMemo(() => seasons.map((season) => copy.detail.season(season.index ?? 0)), [seasons]);
  const reveal = useCallback(
    (index: number, ratingKey: string) => {
      const redirect = onEnter() && ratingKey !== seasonKey && seasonKey ? nodes.current.get(seasonKey) : null;
      if (redirect) {
        void Promise.resolve().then(() => redirect.focus());
        return;
      }
      onFocusSeason?.(ratingKey);
      scroller.current?.scrollTo({ x: ux(chipOffset(labels, index)), animated: true });
    },
    [onEnter, onFocusSeason, seasonKey, nodes, labels],
  );
  return (
    <ScrollView
      ref={scroller}
      horizontal
      scrollEnabled={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsContent}
      style={styles.chips}>
      <SpatialNavigationView direction="horizontal" style={styles.chipsRow}>
        {seasons.map((season, index) => (
          <View key={season.ratingKey} style={styles.chipSlot}>
            <ChoiceButton
              variant="chip"
              text={labels[index]}
              selected={season.ratingKey === seasonKey}
              onSelect={() => onSeason(season.ratingKey)}
              onFocus={() => reveal(index, season.ratingKey)}
              nodeRef={(node) => {
                nodes.current.set(season.ratingKey, node);
              }}
              testID={`season-${season.index ?? 0}`}
            />
          </View>
        ))}
      </SpatialNavigationView>
    </ScrollView>
  );
}

export default function SeriesView({
  item,
  seasons,
  seasonKey,
  episodes,
  resume = null,
  pending = false,
  onSeason,
  onSeasonFocus,
  onEpisode,
  onBack,
  onRetryEpisodes,
  onPlay,
  onWatched,
  notice = null,
  isActive = true,
  release = null,
}: SeriesViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const panelSize = { width: screenWidth, height: ux(PANEL_HEIGHT + radius.xl) };
  const badges = useLanguageBadges(item);
  const quality = qualityLabel(item.media[0]?.videoResolution);
  const surface = item.art ? 'image' : 'plain';
  const zone = useRef<Zone>('top');
  const nodes = useRef(new Map<string, SpatialNavigationNodeRef | null>());
  const [focused, setFocused] = useState<PlexItem | null>(null);
  const [focusedSeason, setFocusedSeason] = useState<string | null>(seasonKey);
  const shown = focusedSeason === seasonKey ? focused : null;

  const inTop = useCallback(() => {
    zone.current = 'top';
  }, []);
  const enterChips = useCallback(() => {
    const entering = zone.current !== 'chips';
    zone.current = 'chips';
    return entering;
  }, []);
  const onFocusEpisode = useCallback(
    (episode: PlexItem) => {
      zone.current = 'episodes';
      setFocusedSeason(seasonKey);
      setFocused(episode);
    },
    [seasonKey],
  );

  const inRail = useCallback(() => {
    zone.current = 'episodes';
  }, []);

  const isEntering = useCallback(() => zone.current !== 'episodes', []);

  const back = useCallback(() => {
    if (zone.current !== 'episodes' || !seasonKey) return false;
    const node = nodes.current.get(seasonKey);
    if (!node) return false;
    node.focus();
    return true;
  }, [seasonKey]);
  useBackAction(back, isActive);

  const facts = [
    seasons.length > 0 ? copy.detail.seasons(seasons.length) : null,
    item.year === null ? null : String(item.year),
    item.genre && genreName(item.genre),
  ]
    .filter(Boolean)
    .join(' · ');

  const resumeLabel = resume ? episodeLabel(resume) : null;
  const resuming = resume !== null && (resume.viewOffset ?? 0) > 0;
  const primaryText =
    resume === null
      ? pending
        ? copy.detail.play
        : null
      : resuming
        ? resumeLabel
          ? copy.detail.resumeEpisode(resumeLabel)
          : copy.detail.resumeAt(formatClock(resume.viewOffset ?? 0))
        : resumeLabel
          ? copy.detail.playEpisode(resumeLabel)
          : copy.detail.play;
  const queued = useRef(false);
  const playResume = useCallback(() => {
    if (resume) onPlay?.(resume, !resuming);
    else queued.current = pending;
  }, [resume, resuming, pending, onPlay]);
  useEffect(() => {
    if (pending) return;
    if (queued.current && isActive) playResume();
    queued.current = false;
  }, [pending, isActive, playResume]);
  const playFromStart = useCallback(() => {
    if (resume) onPlay?.(resume, true);
  }, [resume, onPlay]);

  const playEpisode = useMemo(() => (onPlay ? (episode: PlexItem) => onPlay(episode, false) : undefined), [onPlay]);

  const season = seasons.length > 1 ? seasons.find((entry) => entry.ratingKey === seasonKey) : undefined;
  const seasonWatched = season !== undefined && isWatched(season);
  const showWatched = isWatched(item);
  const [asked, setAsked] = useState(false);
  const forgetAsked = useCallback(() => setAsked(false), []);
  const toggleShow = () => {
    if (asked) onWatched?.(item, !showWatched);
    setAsked(!asked);
  };

  const list = episodes.status === 'ready' ? episodes.data : null;
  const initial = list ? resumeIndex(list) : 0;
  const current = shown ?? (list && list.length > 0 ? list[initial] : null);
  const count = list ? copy.detail.episodeCount(list.length) : null;
  const holdable = playEpisode !== undefined && list !== null && list.length > 0;
  const noSeason = seasons.length === 0;

  const body = useMemo(() => {
    if (pending) return <View style={styles.railBox} testID="episodes-loading" />;
    if (noSeason) {
      return (
        <View style={styles.railBox}>
          <Text style={styles.empty}>{copy.detail.noSeason}</Text>
        </View>
      );
    }
    if (episodes.status === 'loading') return <View style={styles.railBox} testID="episodes-loading" />;
    if (episodes.status === 'error') {
      return (
        <View style={styles.railMessage}>
          <StateMessage
            testID="episodes-error"
            title={copy.connexion.serverDown.title}
            actions={[
              { label: copy.connexion.retry, onSelect: onRetryEpisodes, onFocus: inRail, testID: 'episodes-retry' },
            ]}
          />
        </View>
      );
    }
    if (episodes.data.length === 0) {
      return (
        <View style={styles.railBox}>
          <Text style={styles.empty}>{copy.detail.noEpisode}</Text>
        </View>
      );
    }
    return (
      <EpisodeRail
        key={seasonKey ?? 'none'}
        episodes={episodes.data}
        initialIndex={initial}
        onSelect={playEpisode ?? onEpisode}
        onLongSelect={playEpisode ? onEpisode : undefined}
        onFocusEpisode={onFocusEpisode}
        isEntering={isEntering}
        testID="episode"
      />
    );
  }, [
    pending,
    noSeason,
    episodes,
    seasonKey,
    initial,
    onEpisode,
    playEpisode,
    onFocusEpisode,
    isEntering,
    inRail,
    onRetryEpisodes,
  ]);

  return (
    <SpatialNavigationRoot isActive={isActive}>
      <View style={styles.screen} testID="detail-screen">
        <Backdrop path={item.art} />
        <View style={styles.content}>
          <View style={styles.block}>
            <Rise stage={0} style={styles.textGroup}>
              <Text style={styles.overline} numberOfLines={1}>
                {copy.detail.showOverline}
              </Text>
              <Text style={styles.title} accessibilityRole="header" numberOfLines={TITLE_LINES}>
                {item.title}
              </Text>
              <View style={styles.facts}>
                {facts !== '' && <Text style={styles.factsText}>{facts}</Text>}
                {quality && (
                  <View style={styles.quality} testID="detail-quality">
                    <Text style={styles.qualityText}>{quality}</Text>
                  </View>
                )}
                <LanguageBadges badges={badges} />
              </View>
              {notice !== null ? (
                <Text style={styles.release} numberOfLines={1} accessibilityLiveRegion="polite" testID="detail-notice">
                  {notice}
                </Text>
              ) : (
                release !== null && (
                  <Text style={styles.release} numberOfLines={1} testID="detail-next-release">
                    {releaseLabel(release, new Date())}
                  </Text>
                )
              )}
              {item.summary !== '' && (
                <Text style={styles.summary} numberOfLines={layout.hero.summaryLines}>
                  {item.summary}
                </Text>
              )}
            </Rise>
            <Rise stage={1}>
              <SpatialNavigationView direction="horizontal" style={styles.actions}>
                {primaryText !== null ? (
                  <>
                    <DefaultFocus>
                      <FocusablePressable
                        text={primaryText}
                        onSelect={playResume}
                        onFocus={inTop}
                        surface={surface}
                        testID="show-play"
                      />
                    </DefaultFocus>
                    {resuming && (
                      <FocusablePressable
                        text={copy.detail.fromStart}
                        onSelect={playFromStart}
                        onFocus={inTop}
                        surface={surface}
                        testID="show-from-start"
                      />
                    )}
                  </>
                ) : (
                  <DefaultFocus>
                    <FocusablePressable
                      text={copy.detail.back}
                      onSelect={onBack}
                      onFocus={inTop}
                      surface={surface}
                      testID="detail-back"
                    />
                  </DefaultFocus>
                )}
                {onWatched && season && (
                  <FocusablePressable
                    text={copy.detail.markSeason(!seasonWatched)}
                    onSelect={() => onWatched(season, !seasonWatched)}
                    onFocus={inTop}
                    surface="plain"
                    testID="season-watched"
                  />
                )}
                {onWatched && !noSeason && (
                  <FocusablePressable
                    text={asked ? copy.detail.markShowConfirm : copy.detail.markShow(!showWatched)}
                    onSelect={toggleShow}
                    onFocus={inTop}
                    onBlur={forgetAsked}
                    surface="plain"
                    testID="show-watched"
                  />
                )}
              </SpatialNavigationView>
            </Rise>
          </View>
        </View>
        <View style={styles.dock} pointerEvents="box-none" testID="detail-dock">
          <Material path={item.art} style={styles.panel} size={panelSize} delayMs={2 * motion.screen.stagger}>
            <View style={styles.panelBody} testID="detail-seasons">
              <View style={styles.header}>
                {noSeason ? (
                  <View style={styles.chips} />
                ) : (
                  <SeasonChips
                    seasons={seasons}
                    seasonKey={seasonKey}
                    onSeason={onSeason}
                    onFocusSeason={onSeasonFocus}
                    onEnter={enterChips}
                    nodes={nodes}
                  />
                )}
                {holdable && (
                  <Text style={styles.count} testID="episode-hint">
                    {copy.holdHint}
                  </Text>
                )}
                {count && (
                  <Text style={styles.count} testID="episode-count">
                    {count}
                  </Text>
                )}
              </View>
              {body}
              <Text style={styles.episodeSummary} numberOfLines={1} testID="episode-summary">
                {current?.summary ?? ''}
              </Text>
            </View>
          </Material>
        </View>
      </View>
    </SpatialNavigationRoot>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: ux(layout.content.x),
    paddingTop: ux(layout.content.y),
    paddingBottom: ux(PANEL_HEIGHT + PANEL_BLOCK_GAP),
  },
  overline: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  block: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: ux(space.sm),
  },
  textGroup: {
    alignItems: 'flex-start',
    gap: ux(space.sm),
  },
  title: {
    ...heroTitleStyle(),
    color: colors.text,
    maxWidth: ux(TEXT_WIDTH),
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: ux(space.sm),
    maxWidth: ux(FACTS_WIDTH),
  },
  factsText: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  quality: {
    paddingHorizontal: ux(space.xs),
    borderRadius: ux(radius.sm),
    backgroundColor: colors.control,
  },
  qualityText: {
    ...textStyle('meta'),
    color: colors.text,
  },
  release: {
    ...textStyle('label'),
    color: colors.text,
    maxWidth: ux(TEXT_WIDTH),
  },
  summary: {
    ...textStyle('body'),
    color: colors.textMuted,
    maxWidth: ux(TEXT_WIDTH),
  },
  actions: {
    flexDirection: 'row',
    gap: ux(space.md),
    marginTop: ux(space.xs),
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -ux(radius.xl),
  },
  panel: {
    height: ux(PANEL_HEIGHT + radius.xl),
  },
  panelBody: {
    height: ux(PANEL_HEIGHT),
    paddingTop: ux(PANEL_TOP),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ux(CHIPS_HEIGHT),
    paddingRight: ux(layout.content.x),
  },
  chips: {
    flex: 1,
    height: ux(CHIPS_SCROLL_HEIGHT),
  },
  chipsContent: {
    paddingLeft: ux(layout.content.x),
    paddingVertical: ux(space.xs),
    alignItems: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipSlot: {
    marginRight: ux(space.sm),
  },
  count: {
    ...textStyle('meta'),
    color: colors.textMuted,
    marginLeft: ux(space.md),
  },
  railBox: {
    height: ux(EPISODE_RAIL_HEIGHT),
    paddingHorizontal: ux(layout.content.x),
    justifyContent: 'center',
  },
  railMessage: {
    height: ux(EPISODE_RAIL_HEIGHT),
    justifyContent: 'center',
  },
  empty: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
  episodeSummary: {
    ...textStyle('meta'),
    color: colors.textMuted,
    height: ux(SUMMARY_HEIGHT),
    marginTop: ux(space.xs),
    paddingHorizontal: ux(layout.content.x),
  },
});

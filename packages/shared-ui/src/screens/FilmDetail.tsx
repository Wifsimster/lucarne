import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import type { EpisodeRelease, PlexItem } from '@lucarne/plex';
import Backdrop from '../components/Backdrop';
import FocusablePressable from '../components/FocusablePressable';
import LanguageBadges from '../components/LanguageBadges';
import Material from '../components/Material';
import Rise from '../components/Rise';
import RevealBar from '../components/RevealBar';
import { copy } from '../copy';
import {
  backdropPath,
  fileSummary,
  formatClock,
  formatDuration,
  hasTracks,
  progressRatio,
  qualityLabel,
  ratingLabel,
  releaseLabel,
  remainingLabel,
  trackSummary,
} from '../format';
import { genreName } from '../plex/genres';
import { useLanguageBadges } from '../plex/useLanguageBadges';
import { watchedState } from '../plex/watched';
import { card, colors, heroTitleStyle, layout, motion, radius, space, textStyle, ux } from '../theme';

const columns = (count: number): number => count * layout.grid.column + (count - 1) * layout.grid.gutter;

const TEXT_WIDTH = columns(layout.detail.textColumns);
const FACTS_WIDTH = columns(layout.detail.textColumns + 1);
const PROGRESS_WIDTH = columns(3);
const TITLE_LINES = 2;
const PANEL_HEIGHT = 168;
const PANEL_BLOCK_GAP = 130;
const PANEL_LABEL_WIDTH = 200;

export const FILM_BLOCK_BOTTOM = layout.safeArea.y + PANEL_HEIGHT + PANEL_BLOCK_GAP;

interface FilmViewProps {
  item: PlexItem;
  onPlay?: (item: PlexItem, fromStart: boolean) => void;
  onTracks?: (item: PlexItem) => void;
  onWatched?: (item: PlexItem, watched: boolean) => void;
  notice?: string | null;
  isActive?: boolean;
  release?: EpisodeRelease | null;
}

export default function FilmView({
  item,
  onPlay,
  onTracks,
  onWatched,
  notice = null,
  isActive = true,
  release = null,
}: FilmViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const panelSize = { width: screenWidth - 2 * ux(layout.content.x), height: ux(PANEL_HEIGHT) };
  const badges = useLanguageBadges(item);
  const quality = qualityLabel(item.media[0]?.videoResolution);
  const progress = progressRatio(item);
  const remaining = remainingLabel(item);
  const resuming = item.viewOffset !== null && item.viewOffset > 0;
  const isEpisode = item.type === 'episode';
  const { watched } = watchedState(item);
  const facts = [
    watched ? copy.detail.watched : null,
    item.year === null ? null : String(item.year),
    item.duration ? formatDuration(item.duration) : null,
    item.genre && genreName(item.genre),
    ratingLabel(item.contentRating),
  ]
    .filter(Boolean)
    .join(' · ');
  const file = fileSummary(item);
  const tracks = trackSummary(item);
  const art = backdropPath(item);
  const surface = art ? 'image' : 'plain';
  const overline = isEpisode ? item.grandparentTitle : copy.detail.overline;
  const place = isEpisode ? copy.detail.episode(item.parentIndex, item.index) : null;
  const ids = isEpisode
    ? { play: 'episode-play', fromStart: 'episode-from-start', tracks: 'episode-tracks', watched: 'episode-watched' }
    : { play: 'film-play', fromStart: 'film-from-start', tracks: 'film-tracks', watched: 'film-watched' };
  const playFromStart = () => onPlay?.(item, true);
  const playResume = () => onPlay?.(item, !resuming);
  const openTracks = () => onTracks?.(item);
  const toggleWatched = () => onWatched?.(item, !watched);
  const primary = (
    <FocusablePressable
      text={resuming ? copy.detail.resumeAt(formatClock(item.viewOffset ?? 0)) : copy.detail.play}
      onSelect={playResume}
      surface={surface}
      testID={ids.play}
    />
  );

  return (
    <SpatialNavigationRoot isActive={isActive}>
      <View style={styles.screen} testID="detail-screen">
        <Backdrop path={art} />
        <View style={styles.content}>
          <View style={styles.block}>
            <Rise stage={0} style={styles.textGroup}>
              <View style={styles.heading}>
                <View style={styles.overlineRow} testID="detail-overline">
                  {!!overline && (
                    <Text style={styles.overline} numberOfLines={1}>
                      {overline}
                    </Text>
                  )}
                  {place !== null && (
                    <Text style={styles.place} numberOfLines={1} testID="detail-place">
                      {overline ? `\u00a0· ${place}` : place}
                    </Text>
                  )}
                </View>
                <Text style={styles.title} accessibilityRole="header" numberOfLines={TITLE_LINES}>
                  {item.title}
                </Text>
              </View>
              <View style={styles.facts}>
                {facts !== '' && <Text style={styles.factsText}>{facts}</Text>}
                {quality && (
                  <View style={styles.quality} testID="detail-quality">
                    <Text style={styles.qualityText}>{quality}</Text>
                  </View>
                )}
                <LanguageBadges badges={badges} />
              </View>
              {release !== null && (
                <Text style={styles.release} numberOfLines={1} testID="detail-next-release">
                  {releaseLabel(release, new Date())}
                </Text>
              )}
              {item.summary !== '' && (
                <Text style={styles.summary} numberOfLines={layout.detail.summaryLines}>
                  {item.summary}
                </Text>
              )}
              {progress !== null && remaining && (
                <View style={styles.progress} testID="detail-progress">
                  <Text style={styles.remaining}>{remaining}</Text>
                  <View style={styles.trackBox}>
                    <RevealBar
                      ratio={progress}
                      width={ux(PROGRESS_WIDTH)}
                      style={styles.fill}
                      testID="detail-progress-fill"
                    />
                  </View>
                </View>
              )}
              {notice !== null && (
                <Text style={styles.release} accessibilityLiveRegion="polite" testID="detail-notice">
                  {notice}
                </Text>
              )}
            </Rise>
            <Rise stage={1}>
              <SpatialNavigationView direction="horizontal" style={styles.actions}>
                <DefaultFocus>{primary}</DefaultFocus>
                {resuming && (
                  <FocusablePressable
                    text={copy.detail.fromStart}
                    onSelect={playFromStart}
                    surface={surface}
                    testID={ids.fromStart}
                  />
                )}
                {hasTracks(item) && (
                  <FocusablePressable
                    text={copy.detail.tracksButton}
                    onSelect={openTracks}
                    surface={surface}
                    testID={ids.tracks}
                  />
                )}
                {(isEpisode || onWatched) && (
                  <FocusablePressable
                    text={watched ? copy.detail.markUnwatched : copy.detail.markWatched}
                    onSelect={toggleWatched}
                    surface="plain"
                    testID={ids.watched}
                  />
                )}
              </SpatialNavigationView>
            </Rise>
          </View>
        </View>
        <View style={styles.dock} pointerEvents="box-none" testID="detail-dock">
          <Material path={art} style={styles.panel} size={panelSize} delayMs={2 * motion.screen.stagger}>
            <View style={styles.panelBody} testID="detail-tracks">
              {file && (
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>{copy.detail.file}</Text>
                  <Text style={styles.rowValue} numberOfLines={1}>
                    {file}
                  </Text>
                </View>
              )}
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{copy.detail.audio}</Text>
                <Text style={styles.rowValue} numberOfLines={1}>
                  {tracks.audio}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{copy.detail.subtitles}</Text>
                <Text style={styles.rowValue} numberOfLines={1}>
                  {tracks.subtitles}
                </Text>
              </View>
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
    paddingBottom: ux(FILM_BLOCK_BOTTOM),
  },
  overlineRow: {
    flexDirection: 'row',
    maxWidth: ux(FACTS_WIDTH),
  },
  overline: {
    ...textStyle('label'),
    color: colors.textMuted,
    flexShrink: 1,
  },
  place: {
    ...textStyle('label'),
    color: colors.textMuted,
    flexShrink: 0,
  },
  block: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: ux(space.md),
  },
  textGroup: {
    alignItems: 'flex-start',
    gap: ux(space.md),
  },
  heading: {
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
  progress: {
    marginTop: ux(space.xs),
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.md),
  },
  remaining: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
  trackBox: {
    width: ux(PROGRESS_WIDTH),
    height: ux(card.progressHeight),
    backgroundColor: colors.progressTrack,
    borderRadius: ux(radius.sm),
    overflow: 'hidden',
  },
  fill: {
    height: ux(card.progressHeight),
    backgroundColor: colors.accent,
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
    bottom: ux(layout.safeArea.y),
    paddingHorizontal: ux(layout.content.x),
  },
  panel: {
    height: ux(PANEL_HEIGHT),
  },
  panelBody: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: ux(space.xl - space.xs),
    gap: ux(space.xs),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.md),
  },
  rowLabel: {
    ...textStyle('meta'),
    color: colors.textMuted,
    width: ux(PANEL_LABEL_WIDTH),
  },
  rowValue: {
    ...textStyle('meta'),
    color: colors.text,
    flex: 1,
  },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlexChapter } from '@lucarne/plex';
import { copy } from '../../copy';
import { formatClock, formatDuration } from '../../format';
import { colors, gradientStyle, layout, radius, space, textStyle, ux } from '../../theme';
import SeekBar from './SeekBar';
import { chapterLabel } from './chapters';
import { endClock, remainingClock } from './heading';
import { ICON_INSET } from './TransportButton';

const HEADING_WIDTH = layout.detail.textColumns * (layout.grid.column + layout.grid.gutter) - layout.grid.gutter;

export function PlayerScrims({ top }: { top: boolean }) {
  return (
    <>
      {top && (
        <View pointerEvents="none" style={[styles.scrimTop, gradientStyle('playerTop')]} testID="player-scrim-top" />
      )}
      <View
        pointerEvents="none"
        style={[styles.scrimBottom, gradientStyle('playerBottom')]}
        testID="player-scrim-bottom"
      />
    </>
  );
}

interface PlayerHeadingProps {
  title: string;
  subtitle?: string | null;
  duration?: number;
  quality?: string | null;
}

export function PlayerHeading({ title, subtitle, duration, quality }: PlayerHeadingProps) {
  const length = duration && duration > 0 ? formatDuration(duration * 1000) : null;
  return (
    <View style={styles.heading} testID="player-heading">
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {(!!subtitle || !!length || !!quality) && (
        <View style={styles.facts} testID="player-facts">
          {(!!subtitle || !!length) && (
            <View style={styles.factsText}>
              {!!subtitle && (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              )}
              {!!length && (
                <Text style={styles.length} numberOfLines={1} testID="player-length">
                  {subtitle ? `\u00a0· ${length}` : length}
                </Text>
              )}
            </View>
          )}
          {!!quality && (
            <View style={styles.quality} accessibilityLabel={copy.player.quality(quality)} testID="player-quality">
              <Text style={styles.qualityText}>{quality}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

interface ProgressLineProps {
  currentTime: number;
  duration: number;
  thumb?: boolean;
  elapsedTestID?: string;
  chapters?: readonly PlexChapter[];
}

export function ProgressLine({ currentTime, duration, thumb = false, elapsedTestID, chapters }: ProgressLineProps) {
  const elapsed = Math.min(Math.max(0, currentTime), duration || currentTime);
  const chapter = chapterLabel(chapters, elapsed);
  return (
    <View testID="player-progress">
      <SeekBar currentTime={elapsed} duration={duration} thumb={thumb} chapters={chapters} />
      <View style={styles.times}>
        <View style={styles.start}>
          <Text style={styles.time} testID={elapsedTestID ?? 'player-elapsed'}>
            {formatClock(elapsed * 1000)}
          </Text>
          {chapter !== null && (
            <Text style={styles.chapter} numberOfLines={1} testID="player-chapter">
              {chapter}
            </Text>
          )}
        </View>
        <View style={styles.end}>
          {duration > 0 && (
            <Text style={styles.endsAt} testID="player-ends-at">
              {endClock(duration - elapsed, Date.now())}
            </Text>
          )}
          <Text style={styles.time} testID="player-remaining">
            {remainingClock(formatClock(Math.max(0, duration - elapsed) * 1000))}
          </Text>
        </View>
      </View>
    </View>
  );
}

export const chromeStyles = StyleSheet.create({
  bottom: {
    position: 'absolute',
    start: ux(layout.content.x),
    end: ux(layout.content.x),
    bottom: ux(layout.content.y),
    gap: ux(space.md),
  },
  stack: {
    gap: ux(space.md),
  },
  controlRow: {
    height: ux(layout.buttonHeight),
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.sm),
    marginStart: -ux(ICON_INSET),
  },
});

const styles = StyleSheet.create({
  scrimTop: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    height: ux(layout.player.scrimTop),
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    height: ux(layout.player.scrimBottom),
  },
  heading: {
    position: 'absolute',
    top: ux(layout.content.y),
    start: ux(layout.content.x),
    maxWidth: ux(HEADING_WIDTH),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  facts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.sm),
  },
  factsText: {
    flexDirection: 'row',
    flexShrink: 1,
  },
  subtitle: {
    ...textStyle('label'),
    color: colors.text,
    flexShrink: 1,
  },
  length: {
    ...textStyle('label'),
    color: colors.text,
    flexShrink: 0,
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
  start: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: ux(space.sm),
    flexShrink: 1,
  },
  chapter: {
    ...textStyle('label'),
    color: colors.textMuted,
    flexShrink: 1,
  },
  end: {
    flexDirection: 'row',
    flexShrink: 0,
    alignItems: 'baseline',
    gap: ux(space.sm),
  },
  endsAt: {
    ...textStyle('label'),
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: ux(space.lg),
    marginTop: ux(space.xs),
  },
  time: {
    ...textStyle('label'),
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});

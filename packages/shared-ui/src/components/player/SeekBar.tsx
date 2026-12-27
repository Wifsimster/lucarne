import React from 'react';
import { View, StyleSheet, I18nManager } from 'react-native';
import type { PlexChapter } from '@lucarne/plex';
import { copy } from '../../copy';
import { card, colors, layout, radius, space, ux } from '../../theme';
import { chapterMarks } from './chapters';

const CHAPTER_GAP = 4;

const toPercent = (value: number): `${number}%` => `${value}%`;

interface SeekBarProps {
  currentTime: number;
  duration: number;
  thumb?: boolean;
  chapters?: readonly PlexChapter[];
}

export function progressPercent(currentTime: number, duration: number): number {
  if (!duration) return 0;
  return Math.min(100, Math.max(0, (currentTime / duration) * 100));
}

const ChapterMarks = React.memo(({ chapters, duration }: Pick<SeekBarProps, 'chapters' | 'duration'>) => (
  <>
    {chapterMarks(chapters, duration).map((percent) => (
      <View
        key={percent}
        style={[styles.chapter, I18nManager.isRTL ? { right: toPercent(percent) } : { left: toPercent(percent) }]}
        testID="seek-bar-chapter"
      />
    ))}
  </>
));

const SeekBar = React.memo(({ currentTime, duration, thumb = false, chapters }: SeekBarProps) => {
  const percentage = progressPercent(currentTime, duration);
  const thumbPosition = I18nManager.isRTL ? { right: toPercent(percentage) } : { left: toPercent(percentage) };

  return (
    <View
      style={styles.container}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={copy.player.progress}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percentage)}
      testID="seek-bar">
      <View style={styles.track}>
        <View style={[styles.played, { width: toPercent(percentage) }]} testID="seek-bar-played" />
        <ChapterMarks chapters={chapters} duration={duration} />
      </View>
      {thumb && <View style={[styles.thumb, thumbPosition]} testID="seek-bar-thumb" />}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    height: ux(layout.player.barHeight),
    justifyContent: 'center',
  },
  track: {
    height: ux(card.progressHeight),
    backgroundColor: colors.progressTrack,
    borderRadius: ux(radius.pill),
    overflow: 'hidden',
  },
  played: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  chapter: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: ux(CHAPTER_GAP),
    marginStart: -ux(CHAPTER_GAP) / 2,
    backgroundColor: colors.bg,
  },
  thumb: {
    position: 'absolute',
    width: ux(space.md),
    height: ux(space.md),
    marginStart: -ux(space.md) / 2,
    borderRadius: ux(radius.pill),
    backgroundColor: colors.text,
  },
});

export default SeekBar;

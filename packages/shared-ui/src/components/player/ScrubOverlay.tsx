import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { PlexChapter } from '@lucarne/plex';
import { PlayerHeading, PlayerScrims, ProgressLine, chromeStyles } from './PlayerChrome';

interface ScrubOverlayProps {
  targetTime: number;
  duration: number;
  title?: string;
  subtitle?: string | null;
  quality?: string | null;
  chapters?: readonly PlexChapter[];
}

const ScrubOverlay: React.FC<ScrubOverlayProps> = React.memo(
  ({ targetTime, duration, title, subtitle, quality, chapters }) => (
    <View style={styles.container} testID="scrub-overlay" pointerEvents="none">
      <PlayerScrims top={!!title} />
      {!!title && <PlayerHeading title={title} subtitle={subtitle} duration={duration} quality={quality} />}
      <View style={chromeStyles.bottom} testID="scrub-bottom">
        <ProgressLine
          currentTime={targetTime}
          duration={duration}
          thumb
          elapsedTestID="scrub-time"
          chapters={chapters}
        />
        <View style={chromeStyles.controlRow} />
      </View>
    </View>
  ),
);

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
});

export default ScrubOverlay;

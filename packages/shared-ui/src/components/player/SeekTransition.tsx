import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { PlexItem } from '@lucarne/plex';
import Backdrop from '../Backdrop';
import ScrubOverlay from './ScrubOverlay';
import { playerHeading } from './heading';
import { colors, layout, ux } from '../../theme';

interface SeekTransitionProps {
  item: PlexItem;
  positionMs: number;
}

const SeekTransition: React.FC<SeekTransitionProps> = React.memo(({ item, positionMs }) => {
  const durationMs = item.duration ?? item.media[0]?.parts[0]?.duration ?? 0;
  return (
    <View style={styles.container} testID="seek-transition">
      <Backdrop path={item.art ?? item.thumb} />
      <ScrubOverlay
        targetTime={positionMs / 1000}
        duration={durationMs / 1000}
        chapters={item.chapters}
        {...playerHeading(item)}
      />
      <View style={styles.spinner} testID="seek-spinner" pointerEvents="none">
        <ActivityIndicator size="small" color={colors.text} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
  },
  spinner: {
    position: 'absolute',
    top: ux(layout.content.y),
    right: ux(layout.content.x),
    zIndex: 11,
  },
});

export default SeekTransition;

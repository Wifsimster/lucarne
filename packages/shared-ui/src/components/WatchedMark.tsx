import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCount } from '../format';
import type { WatchedState } from '../plex/watched';
import { colors, radius, space, textStyle, typeScale, ux } from '../theme';
import { CheckIcon } from './icons';

const MARK_SIZE = typeScale.meta.lineHeight;
const CHECK_SIZE = typeScale.meta.fontSize;

export const WATCHED_MARK_ROOM = MARK_SIZE + space.xs;

const WatchedMark = React.memo(({ watched, left }: WatchedState) => {
  if (!watched && left <= 0) return null;
  return (
    <View
      style={styles.mark}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={watched ? 'mark-watched' : 'mark-left'}>
      {watched ? (
        <CheckIcon size={CHECK_SIZE} color={colors.text} />
      ) : (
        <Text style={styles.count}>{formatCount(left)}</Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  mark: {
    position: 'absolute',
    top: ux(space.xs),
    right: ux(space.xs),
    minWidth: ux(MARK_SIZE),
    height: ux(MARK_SIZE),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ux(radius.sm),
    backgroundColor: colors.scrim,
  },
  count: {
    ...textStyle('meta'),
    color: colors.text,
    marginHorizontal: ux(space.xs),
  },
});

export default WatchedMark;

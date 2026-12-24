import React, { useCallback } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { colors, radius, space, textStyle, ux } from '../theme';
import { CheckIcon } from './icons';

export const TRACK_ROW_HEIGHT = 96;
const CHECK_SIZE = 36;
const DETAIL_DIM = 0.78;

interface TrackRowProps {
  title: string;
  detail?: string | null;
  selected: boolean;
  onSelect: () => void;
  onFocus?: () => void;
  testID?: string;
}

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

function TrackRowBody({
  title,
  detail,
  selected,
  isFocused,
}: Pick<TrackRowProps, 'title' | 'detail' | 'selected'> & { isFocused: boolean }) {
  const titleColor = isFocused ? colors.onFocusFill : selected ? colors.accent : colors.text;
  const detailColor = isFocused ? colors.onFocusFill : colors.textMuted;
  const checkColor = isFocused ? colors.onFocusFill : colors.accent;
  return (
    <View style={[styles.row, isFocused && styles.rowFocused]}>
      <View style={styles.texts}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>
        {detail ? (
          <Text style={[styles.detail, { color: detailColor }, isFocused && styles.detailFocused]} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={styles.check} testID={selected ? 'track-check' : undefined}>
        {selected ? <CheckIcon size={CHECK_SIZE} color={checkColor} /> : null}
      </View>
    </View>
  );
}

const TrackRow = React.memo(({ title, detail = null, selected, onSelect, onFocus, testID }: TrackRowProps) => {
  const select = useCallback(() => onSelect(), [onSelect]);
  return (
    <SpatialNavigationFocusableView
      onSelect={select}
      onFocus={onFocus}
      style={styles.node}
      viewProps={{
        testID,
        accessibilityLabel: detail ? `${title}, ${detail}` : title,
        accessibilityState: { selected },
        ...webProps,
      }}>
      {({ isFocused }) => <TrackRowBody title={title} detail={detail} selected={selected} isFocused={isFocused} />}
    </SpatialNavigationFocusableView>
  );
});

const styles = StyleSheet.create({
  node: {
    flexShrink: 0,
    height: ux(TRACK_ROW_HEIGHT),
  },
  row: {
    height: ux(TRACK_ROW_HEIGHT),
    paddingHorizontal: ux(space.md),
    borderRadius: ux(radius.lg),
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowFocused: {
    backgroundColor: colors.focusFill,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    ...textStyle('label'),
  },
  detail: {
    ...textStyle('meta'),
  },
  detailFocused: {
    opacity: DETAIL_DIM,
  },
  check: {
    width: ux(CHECK_SIZE),
    height: ux(CHECK_SIZE),
    marginLeft: ux(space.sm),
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default TrackRow;

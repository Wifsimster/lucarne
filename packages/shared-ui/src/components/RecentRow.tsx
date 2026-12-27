import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { colors, focus, layout, radius, space, textStyle, ux } from '../theme';
import FocusRing from './FocusRing';
import { ClockIcon } from './icons';
import { useLift } from './useLift';

const RECENT_WIDTH = 560;
const ICON_SIZE = 28;

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface RecentRowProps {
  text: string;
  onSelect: (text: string) => void;
  testID?: string;
}

interface BodyProps {
  text: string;
  isFocused: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
}

function Body({ text, isFocused, pressRef }: BodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  const color = isFocused ? colors.onFocusFill : colors.text;
  return (
    <Animated.View style={[styles.row, isFocused && styles.rowFocused, { transform: [{ scale }] }]}>
      <ClockIcon size={ICON_SIZE} color={isFocused ? colors.onFocusFill : colors.textMuted} />
      <Text numberOfLines={1} style={[styles.label, { color }]}>
        {text}
      </Text>
      {isFocused && <FocusRing radius={radius.lg} />}
    </Animated.View>
  );
}

const RecentRow = React.memo(({ text, onSelect, testID }: RecentRowProps) => {
  const pressRef = useRef<(() => void) | null>(null);
  const select = useCallback(() => {
    pressRef.current?.();
    onSelect(text);
  }, [onSelect, text]);
  return (
    <SpatialNavigationFocusableView
      onSelect={select}
      style={styles.node}
      viewProps={{ testID, accessibilityLabel: text, ...webProps }}>
      {({ isFocused }) => <Body text={text} isFocused={isFocused} pressRef={pressRef} />}
    </SpatialNavigationFocusableView>
  );
});

const styles = StyleSheet.create({
  node: {
    width: ux(RECENT_WIDTH),
    maxWidth: '100%',
  },
  row: {
    height: ux(layout.buttonHeight),
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.sm),
    paddingHorizontal: ux(space.md),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.surfaceRaised,
  },
  rowFocused: {
    backgroundColor: colors.focusFill,
  },
  label: {
    ...textStyle('label'),
    flexShrink: 1,
  },
});

export default RecentRow;

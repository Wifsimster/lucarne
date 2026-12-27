import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { colors, focus, layout, radius, ux } from '../theme';
import FocusRing from './FocusRing';
import { useLift } from './useLift';

interface IconButtonProps {
  label: string;
  icon: (color: string) => React.ReactNode;
  onSelect: () => void;
  onFocus?: () => void;
  testID?: string;
}

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface BodyProps {
  icon: (color: string) => React.ReactNode;
  isFocused: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
}

function IconBody({ icon, isFocused, pressRef }: BodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  return (
    <Animated.View
      collapsable={false}
      style={[styles.button, isFocused && styles.buttonFocused, { transform: [{ scale }] }]}>
      {icon(isFocused ? colors.onFocusFill : colors.text)}
      {isFocused && <FocusRing radius={radius.lg} />}
    </Animated.View>
  );
}

const IconButton = React.memo(({ label, icon, onSelect, onFocus, testID }: IconButtonProps) => {
  const pressRef = useRef<(() => void) | null>(null);
  const select = useCallback(() => {
    pressRef.current?.();
    onSelect();
  }, [onSelect]);
  return (
    <SpatialNavigationFocusableView
      onSelect={select}
      onFocus={onFocus}
      style={styles.node}
      viewProps={{ testID, accessibilityLabel: label, ...webProps }}>
      {({ isFocused }) => <IconBody icon={icon} isFocused={isFocused} pressRef={pressRef} />}
    </SpatialNavigationFocusableView>
  );
});

const styles = StyleSheet.create({
  node: {
    flexShrink: 0,
  },
  button: {
    width: ux(layout.buttonHeight),
    height: ux(layout.buttonHeight),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonFocused: {
    backgroundColor: colors.focusFill,
  },
});

export default IconButton;

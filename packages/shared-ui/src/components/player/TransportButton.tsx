import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { colors, focus, layout, radius, space, textStyle, ux } from '../../theme';
import FocusRing from '../FocusRing';
import { useLift, type PressRef } from '../useLift';

export const ICON_INSET = (layout.buttonHeight - layout.player.icon) / 2;

export type TransportIcon = (color: string) => React.ReactNode;

interface FaceProps {
  label: string;
  icon: TransportIcon;
  showLabel: boolean;
  isFocused: boolean;
}

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

function faceStyle(showLabel: boolean, isFocused: boolean) {
  return [styles.face, showLabel ? styles.withLabel : styles.iconOnly, isFocused ? styles.focused : styles.idle];
}

function FaceContent({ label, icon, showLabel, isFocused }: FaceProps) {
  const color = isFocused ? colors.onFocusFill : colors.text;
  return (
    <>
      {icon(color)}
      {showLabel && (
        <Text style={[styles.label, { color }]} numberOfLines={1}>
          {label}
        </Text>
      )}
      {isFocused && <FocusRing radius={radius.lg} />}
    </>
  );
}

function LiveFace(props: FaceProps & { pressRef: PressRef }) {
  const { scale } = useLift(props.isFocused, focus.scaleButton, props.pressRef);
  return (
    <Animated.View
      collapsable={false}
      style={[...faceStyle(props.showLabel, props.isFocused), { transform: [{ scale }] }]}>
      <FaceContent {...props} />
    </Animated.View>
  );
}

export function StaticTransportButton({
  label,
  icon,
  showLabel = false,
  isFocused = false,
}: Partial<FaceProps> & {
  label: string;
  icon: TransportIcon;
}) {
  return (
    <View style={[...faceStyle(showLabel, isFocused), isFocused && styles.lifted]} testID={`transport-static-${label}`}>
      <FaceContent label={label} icon={icon} showLabel={showLabel} isFocused={isFocused} />
    </View>
  );
}

interface TransportButtonProps {
  label: string;
  icon: TransportIcon;
  showLabel?: boolean;
  accessibilityLabel?: string;
  onSelect: () => void;
  onFocus?: () => void;
  testID?: string;
}

const TransportButton = React.memo(
  ({ label, icon, showLabel = false, accessibilityLabel, onSelect, onFocus, testID }: TransportButtonProps) => {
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
        viewProps={{ testID, accessibilityLabel: accessibilityLabel ?? label, ...webProps }}>
        {({ isFocused }) => (
          <LiveFace label={label} icon={icon} showLabel={showLabel} isFocused={isFocused} pressRef={pressRef} />
        )}
      </SpatialNavigationFocusableView>
    );
  },
);

const styles = StyleSheet.create({
  node: {
    flexShrink: 0,
  },
  face: {
    height: ux(layout.buttonHeight),
    borderRadius: ux(radius.lg),
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconOnly: {
    width: ux(layout.buttonHeight),
    justifyContent: 'center',
  },
  withLabel: {
    paddingStart: ux(ICON_INSET),
    paddingEnd: ux(space.md),
    gap: ux(space.sm),
  },
  idle: {
    backgroundColor: 'transparent',
  },
  focused: {
    backgroundColor: colors.focusFill,
  },
  lifted: {
    transform: [{ scale: focus.scaleButton }],
  },
  label: {
    ...textStyle('label'),
  },
});

export default TransportButton;

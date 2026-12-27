import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, easing, focus, motion, radius, space, textStyle, ux } from '../theme';
import FocusRing from './FocusRing';

export const SETTING_ROW_HEIGHT = 104;
const SWITCH_WIDTH = 68;
const SWITCH_HEIGHT = 40;
const KNOB = 32;
const KNOB_INSET = (SWITCH_HEIGHT - KNOB) / 2;
const KNOB_TRAVEL = SWITCH_WIDTH - KNOB - KNOB_INSET * 2;
const NATIVE_DRIVER = Platform.OS !== 'web';

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

function Switch({ on }: { on: boolean }) {
  const { reduced } = useMotionPreference();
  const travel = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    const toValue = on ? 1 : 0;
    if (reduced) {
      travel.setValue(toValue);
      return undefined;
    }
    const timing = Animated.timing(travel, {
      toValue,
      duration: motion.focusOut.durationMs,
      easing: easing(motion.focusOut.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [on, reduced, travel]);
  const translateX = travel.interpolate({ inputRange: [0, 1], outputRange: [0, ux(KNOB_TRAVEL)] });
  return (
    <View style={[styles.switch, on && styles.switchOn]}>
      <Animated.View collapsable={false} style={[styles.knob, on && styles.knobOn, { transform: [{ translateX }] }]} />
    </View>
  );
}

interface SettingRowProps {
  label: string;
  detail?: string | null;
  value?: string;
  on?: boolean;
  accessibilityLabel?: string;
  onSelect: () => void;
  onFocus?: () => void;
  testID?: string;
}

const SettingRow = React.memo(
  ({ label, detail = null, value, on, accessibilityLabel, onSelect, onFocus, testID }: SettingRowProps) => {
    const select = useCallback(() => onSelect(), [onSelect]);
    return (
      <SpatialNavigationFocusableView
        onSelect={select}
        onFocus={onFocus}
        style={styles.node}
        viewProps={{ testID, accessibilityLabel: accessibilityLabel ?? label, ...webProps }}>
        {({ isFocused }) => (
          <View style={[styles.row, isFocused && styles.rowFocused]}>
            <View style={styles.texts}>
              <Text style={styles.label} numberOfLines={1}>
                {label}
              </Text>
              {detail !== null && (
                <Text style={styles.detail} numberOfLines={1}>
                  {detail}
                </Text>
              )}
            </View>
            {value !== undefined && (
              <Text style={styles.value} numberOfLines={1}>
                {value}
              </Text>
            )}
            {on !== undefined && <Switch on={on} />}
            {isFocused && <FocusRing radius={radius.lg} width={focus.border.width} outset={focus.border.outset} />}
          </View>
        )}
      </SpatialNavigationFocusableView>
    );
  },
);

const styles = StyleSheet.create({
  node: {
    flexShrink: 0,
    height: ux(SETTING_ROW_HEIGHT),
  },
  row: {
    height: ux(SETTING_ROW_HEIGHT),
    paddingHorizontal: ux(space.lg),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.lg),
  },
  rowFocused: {
    backgroundColor: colors.surfaceRaised,
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    ...textStyle('label'),
    color: colors.text,
  },
  detail: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
  value: {
    ...textStyle('label'),
    color: colors.text,
    flexShrink: 0,
  },
  switch: {
    width: ux(SWITCH_WIDTH),
    height: ux(SWITCH_HEIGHT),
    padding: ux(KNOB_INSET),
    borderRadius: ux(radius.pill),
    backgroundColor: colors.border,
  },
  switchOn: {
    backgroundColor: colors.focusFill,
  },
  knob: {
    width: ux(KNOB),
    height: ux(KNOB),
    borderRadius: ux(radius.pill),
    backgroundColor: colors.textMuted,
  },
  knobOn: {
    backgroundColor: colors.bg,
  },
});

export default SettingRow;

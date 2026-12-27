import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, focus, ux } from '../theme';

const RING_OUTSET = focus.ringOffset + focus.ringWidth;

interface FocusRingProps {
  radius: number;
  width?: number;
  outset?: number;
}

export default function FocusRing({ radius, width = focus.ringWidth, outset = RING_OUTSET }: FocusRingProps) {
  const inset = -ux(outset);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.ring,
        { top: inset, left: inset, right: inset, bottom: inset },
        { borderWidth: ux(width), borderRadius: ux(radius + outset) },
      ]}
      testID="focus-ring"
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderColor: colors.focusRing,
  },
});

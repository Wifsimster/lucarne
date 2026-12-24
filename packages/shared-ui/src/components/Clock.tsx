import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatTimeOfDay } from '../format';
import { colors, radius, space, textStyle, ux } from '../theme';

export const MINUTE_MS = 60000;

export function useTimeOfDay(): string {
  const [label, setLabel] = useState(() => formatTimeOfDay(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setLabel(formatTimeOfDay(new Date()));
      timer = setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return label;
}

export default function Clock() {
  const label = useTimeOfDay();
  return (
    <View style={styles.box}>
      <Text style={styles.label} numberOfLines={1} testID="top-bar-clock">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: ux(space.sm),
    paddingVertical: ux(space.xs),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.scrim,
  },
  label: {
    ...textStyle('label'),
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});

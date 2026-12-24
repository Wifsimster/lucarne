import { useMemo, useRef } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';

export function useBarTranslate(scale: Animated.Value, knownWidth?: number) {
  const width = useRef(new Animated.Value(knownWidth ?? 0)).current;
  return useMemo(
    () => ({
      onLayout:
        knownWidth === undefined
          ? (event: LayoutChangeEvent) => width.setValue(event.nativeEvent.layout.width)
          : undefined,
      translateX: Animated.multiply(Animated.add(scale, -1), width),
      measured: width.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    }),
    [scale, width, knownWidth],
  );
}

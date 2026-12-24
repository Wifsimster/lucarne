import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, motion } from '../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

export default function RefocusFade({ children }: { children: React.ReactNode }) {
  const { reduced } = useMotionPreference();
  const focused = useIsFocused();
  const was = useRef(focused);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const returned = focused && !was.current;
    was.current = focused;
    if (!returned) return undefined;
    opacity.setValue(0);
    const timing = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.screen.durationMs,
      easing: easing(motion.screen.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [focused, opacity, reduced]);

  return (
    <Animated.View collapsable={false} style={[styles.fill, { opacity }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});

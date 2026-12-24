import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, motion } from '../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

interface FadeInProps {
  animate: boolean;
  children: React.ReactNode;
}

export default function FadeIn({ animate, children }: FadeInProps) {
  const { reduced } = useMotionPreference();
  const opacity = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const play = useRef(animate);

  useEffect(() => {
    if (!play.current) return undefined;
    const timing = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.screen.durationMs,
      easing: easing(motion.screen.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [opacity, reduced]);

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

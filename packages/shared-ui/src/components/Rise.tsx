import React, { useEffect, useRef } from 'react';
import { Animated, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, motion, ux } from '../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

export const riseDelayMs = (stage: number, reduced: boolean): number => (reduced ? 0 : stage * motion.screen.stagger);

interface RiseProps {
  stage: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export default function Rise({ stage, style, children }: RiseProps) {
  const { reduced } = useMotionPreference();
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timing = Animated.timing(appear, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.screen.durationMs,
      delay: riseDelayMs(stage, reduced),
      easing: easing(motion.screen.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [appear, reduced, stage]);

  const rise = reduced ? motion.reduced.slide : motion.screen.rise;
  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [ux(rise), 0] });
  return (
    <Animated.View collapsable={false} style={[style, { opacity: appear, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

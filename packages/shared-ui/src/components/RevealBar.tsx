import React, { useEffect, useRef } from 'react';
import { Animated, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, motion } from '../theme';
import { useBarTranslate } from './useBarTranslate';

const NATIVE_DRIVER = Platform.OS !== 'web';

interface RevealBarProps {
  ratio: number;
  width: number;
  style: StyleProp<ViewStyle>;
  testID?: string;
}

export default function RevealBar({ ratio, width, style, testID }: RevealBarProps) {
  const { reduced } = useMotionPreference();
  const scale = useRef(new Animated.Value(reduced ? ratio : 0)).current;

  useEffect(() => {
    if (reduced) {
      scale.setValue(ratio);
      return undefined;
    }
    const timing = Animated.timing(scale, {
      toValue: ratio,
      duration: motion.progress.revealMs,
      delay: motion.progress.delayMs,
      easing: easing(motion.progress.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [ratio, reduced, scale]);

  const { translateX } = useBarTranslate(scale, width);

  return <Animated.View collapsable={false} style={[style, { width, transform: [{ translateX }] }]} testID={testID} />;
}

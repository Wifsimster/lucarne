import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { useContrastPreference, useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, easing, layout, motion, space, textStyle, ux } from '../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

interface LetterIndicatorProps {
  letter: string | null;
  visible: boolean;
  besideRail?: boolean;
}

export default function LetterIndicator({ letter, visible, besideRail = false }: LetterIndicatorProps) {
  const { reduced } = useMotionPreference();
  const { enhanced } = useContrastPreference();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const target = visible ? 1 : 0;
    if (reduced) {
      opacity.setValue(target);
      return undefined;
    }
    const timing = Animated.timing(opacity, {
      toValue: target,
      duration: motion.letter.fadeMs,
      easing: easing(motion.letter.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [visible, reduced, opacity]);

  if (!letter) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="letter-indicator"
      style={[
        styles.box,
        besideRail && styles.boxBesideRail,
        enhanced ? styles.boxEnhanced : styles.boxMaterial,
        { opacity },
      ]}>
      <Text style={styles.letter} testID="letter-indicator-text">
        {letter}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    right: ux(space.lg),
    top: ux(space.xxl),
    width: ux(layout.letter.size),
    height: ux(layout.letter.size),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ux(space.md),
    borderWidth: ux(layout.letter.border),
  },
  boxBesideRail: {
    right: ux(layout.screen.width - layout.letterRail.left + space.md),
    top: 0,
  },
  boxMaterial: {
    backgroundColor: colors.material,
    borderColor: colors.materialEdge,
  },
  boxEnhanced: {
    backgroundColor: colors.bg,
    borderColor: colors.focusRing,
  },
  letter: {
    ...textStyle('code'),
    letterSpacing: 0,
    color: colors.text,
  },
});

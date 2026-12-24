import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useContrastPreference, useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, easing, image, layout, motion, radius, ux } from '../theme';
import PlexImage from './PlexImage';

const NATIVE_DRIVER = Platform.OS !== 'web';
const BLUR_UPSCALE = layout.screen.width / image.backdropBlur.width;

interface MaterialProps {
  path: string | null;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  size?: { width: number; height: number };
  delayMs?: number;
  appear?: boolean;
}

export default function Material({ path, children, style, size, delayMs = 0, appear: animated = true }: MaterialProps) {
  const { reduced } = useMotionPreference();
  const { enhanced } = useContrastPreference();
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const window = useWindowDimensions();
  const box = size ?? window;
  const appear = useRef(new Animated.Value(animated ? 0 : 1)).current;

  useEffect(() => {
    if (!animated) return undefined;
    const timing = Animated.timing(appear, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.panel.durationMs,
      delay: reduced ? 0 : delayMs,
      easing: easing(motion.panel.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [appear, reduced, animated, delayMs]);

  const slide = reduced ? motion.reduced.slide : motion.panel.slide;
  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [ux(slide), 0] });
  const wanted = path !== null && !enhanced && failed !== path;
  const solid = !wanted || loaded !== path;
  const webBlur = Platform.OS === 'web' ? { filter: `blur(${ux(image.backdropBlur.blur * BLUR_UPSCALE)}px)` } : null;

  return (
    <Animated.View
      collapsable={false}
      style={[styles.panel, style, { opacity: appear, transform: [{ translateY }] }]}
      testID="material">
      <View collapsable={false} style={styles.clip} testID="material-clip">
        {wanted ? (
          <PlexImage
            path={path}
            width={layout.screen.width}
            height={layout.screen.height}
            size={box}
            sourceWidth={image.backdropBlur.width}
            sourceHeight={image.backdropBlur.height}
            blurRadius={image.backdropBlur.blur}
            style={webBlur as object}
            onLoad={() => setLoaded(path)}
            onError={() => setFailed(path)}
          />
        ) : null}
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: solid ? colors.materialSolid : colors.material }]}
          testID={solid ? 'material-solid' : 'material-tint'}
        />
        <View style={styles.edge} />
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    overflow: 'hidden',
  },
  clip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: ux(radius.xl),
    overflow: 'hidden',
    backgroundColor: colors.materialSolid,
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.materialEdge,
  },
});

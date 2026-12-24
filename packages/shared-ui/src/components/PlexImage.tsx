import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  PixelRatio,
  Platform,
  StyleSheet,
  View,
  type ImageStyle,
  type NativeSyntheticEvent,
  type StyleProp,
} from 'react-native';
import { photoUrl, type PhotoOptions } from '@lucarne/plex';
import { usePlex } from '../plex/PlexProvider';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, easing, motion, ux } from '../theme';

interface PlexImageProps {
  path: string | null;
  width: number;
  height: number;
  sourceWidth?: number;
  sourceHeight?: number;
  style?: StyleProp<ImageStyle>;
  options?: PhotoOptions;
  blurRadius?: number;
  fill?: boolean;
  size?: { width: number; height: number };
  fade?: Animated.Value;
  lateFade?: boolean;
  testID?: string;
  onLoad?: () => void;
  onError?: (event: NativeSyntheticEvent<unknown>) => void;
}

const NATIVE_DRIVER = Platform.OS !== 'web';
const INLINE_IMAGE = /^data:image\//;

export default function PlexImage({
  path,
  width,
  height,
  sourceWidth = width,
  sourceHeight = height,
  style,
  options,
  blurRadius,
  fill = false,
  size: exactSize,
  fade,
  lateFade = false,
  testID,
  onLoad,
  onError,
}: PlexImageProps) {
  const { api } = usePlex();
  const { reduced } = useMotionPreference();
  const mountedAt = useRef(Date.now());
  const own = useRef(new Animated.Value(lateFade && !fade ? 0 : 1)).current;
  const playing = useRef<Animated.CompositeAnimation | null>(null);
  const handleLoad = useCallback(() => {
    onLoad?.();
    if (!lateFade || fade) return;
    playing.current?.stop();
    if (Date.now() - mountedAt.current <= motion.image.minLateMs) {
      own.setValue(1);
      return;
    }
    const timing = Animated.timing(own, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.image.fadeMs,
      easing: easing(motion.image.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    playing.current = timing;
    timing.start();
  }, [onLoad, lateFade, fade, own, reduced]);
  useEffect(() => () => playing.current?.stop(), []);
  const ratio = PixelRatio.get();
  const { blur, saturation, opacity, background } = options ?? {};
  const uri = useMemo(() => {
    if (path && INLINE_IMAGE.test(path)) return path;
    return api && path
      ? photoUrl(api.target, path, ux(sourceWidth) * ratio, ux(sourceHeight) * ratio, {
          blur,
          saturation,
          opacity,
          background,
        })
      : null;
  }, [api, path, sourceWidth, sourceHeight, ratio, blur, saturation, opacity, background]);
  const size = exactSize
    ? { position: 'absolute' as const, top: 0, left: 0, width: exactSize.width, height: exactSize.height }
    : fill
      ? StyleSheet.absoluteFill
      : { width: ux(width), height: ux(height) };
  useEffect(() => {
    mountedAt.current = Date.now();
    if (!lateFade || fade) return;
    playing.current?.stop();
    own.setValue(0);
  }, [uri, lateFade, fade, own]);
  if (!uri) return <View style={[styles.empty, size, style]} />;
  return (
    <Animated.Image
      source={{ uri }}
      style={[styles.empty, size, style, { opacity: fade ?? own }]}
      testID={testID}
      resizeMode="cover"
      blurRadius={blurRadius}
      onLoad={handleLoad}
      onError={onError}
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({
  empty: {
    backgroundColor: colors.surface,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, easing, gradientStyle, image, layout, motion } from '../theme';
import { backdropSignal } from '../utils/backdropSignal';
import PlexImage from './PlexImage';

const NATIVE_DRIVER = Platform.OS !== 'web';

interface Layer {
  id: number;
  path: string;
}

interface BackdropLayerProps {
  path: string;
  reduced: boolean;
  onShown: () => void;
  onFailed: () => void;
}

function BackdropLayer({ path, reduced, onShown, onFailed }: BackdropLayerProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const timing = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => () => timing.current?.stop(), []);

  const reveal = useCallback(() => {
    backdropSignal.settle(path);
    timing.current = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? motion.reduced.crossfadeMs : motion.hero.durationMs,
      easing: easing(motion.hero.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.current.start(({ finished }) => {
      if (finished) onShown();
    });
  }, [opacity, reduced, onShown, path]);

  return (
    <PlexImage
      path={path}
      width={layout.screen.width}
      height={layout.screen.height}
      fill
      fade={opacity}
      sourceWidth={image.backdrop.width}
      sourceHeight={image.backdrop.height}
      onLoad={reveal}
      onError={() => {
        backdropSignal.settle(path);
        onFailed();
      }}
      testID="backdrop-layer"
    />
  );
}

interface BackdropProps {
  path: string | null;
  dim?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
}

export default function Backdrop({ path, dim = false, onLayout }: BackdropProps) {
  const { reduced } = useMotionPreference();
  const dimOpacity = useRef(new Animated.Value(dim ? 1 : 0)).current;
  const dimShown = useRef(dim);

  useEffect(() => {
    if (dim === dimShown.current) return undefined;
    dimShown.current = dim;
    const timing = Animated.timing(dimOpacity, {
      toValue: dim ? 1 : 0,
      duration: reduced ? motion.reduced.crossfadeMs : motion.panel.durationMs,
      easing: easing(motion.panel.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [dim, dimOpacity, reduced]);
  const [layers, setLayers] = useState<Layer[]>([]);
  const lastPath = useRef<string | null>(null);
  const counter = useRef(0);

  useEffect(() => {
    if (path === lastPath.current) return;
    lastPath.current = path;
    if (path === null) {
      setLayers([]);
      return;
    }
    counter.current += 1;
    const next = { id: counter.current, path };
    setLayers((previous) => (previous.length > 0 ? [previous[0], next] : [next]));
  }, [path]);

  const shown = useCallback((id: number) => {
    setLayers((previous) => previous.filter((layer) => layer.id >= id));
  }, []);

  const failed = useCallback((id: number) => {
    setLayers((previous) => previous.filter((layer) => layer.id !== id));
  }, []);

  return (
    <View
      collapsable={false}
      style={styles.root}
      onLayout={onLayout}
      pointerEvents="none"
      accessible={false}
      testID="backdrop">
      {layers.map((layer) => (
        <BackdropLayer
          key={layer.id}
          path={layer.path}
          reduced={reduced}
          onShown={() => shown(layer.id)}
          onFailed={() => failed(layer.id)}
        />
      ))}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, gradientStyle('heroSide')]}
        testID="backdrop-veil-side"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, gradientStyle('heroBottom')]}
        testID="backdrop-veil-bottom"
      />
      {layers.length > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.dim, { opacity: dimOpacity }]}
          testID="backdrop-dim"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
  },
  dim: {
    backgroundColor: colors.scrim,
  },
});

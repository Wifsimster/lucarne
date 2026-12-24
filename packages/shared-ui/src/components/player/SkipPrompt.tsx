import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { DefaultFocus } from 'react-tv-space-navigation';
import type { PlexItem } from '@lucarne/plex';
import { useMotionPreference } from '../../accessibility/AccessibilityProvider';
import { copy } from '../../copy';
import { card, colors, easing, layout, motion, radius, space, textStyle, ux } from '../../theme';
import FocusablePressable from '../FocusablePressable';
import Material from '../Material';
import PlexImage from '../PlexImage';
import { useBarTranslate } from '../useBarTranslate';
import { COUNTDOWN_TICK_MS, type SkipView } from './skipPrompt';

const NATIVE_DRIVER = Platform.OS !== 'web';
const THUMB_WIDTH = 288;
const THUMB_HEIGHT = 162;
const COLUMN_WIDTH = 576;
const BAR_BOTTOM = layout.content.y + space.xl;

interface SkipPromptProps {
  view: SkipView;
  positionMs: number;
  durationMs: number;
  next: PlexItem | null;
  onSelect: () => void;
}

const toPercent = (value: number): `${number}%` => `${value}%`;

const SkipPrompt: React.FC<SkipPromptProps> = ({ view, positionMs, durationMs, next, onSelect }) => {
  const { reduced } = useMotionPreference();
  const opacity = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState<boolean>(view.visible);
  const fadeMs = reduced ? motion.reduced.crossfadeMs : motion.skip.fadeMs;

  useEffect(() => {
    if (view.visible) setMounted(true);
    const timing = Animated.timing(opacity, {
      toValue: view.visible ? 1 : 0,
      duration: fadeMs,
      easing: easing(motion.skip.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    const unmount = view.visible ? null : setTimeout(() => setMounted(false), fadeMs);
    return () => {
      timing.stop();
      if (unmount !== null) clearTimeout(unmount);
    };
  }, [view.visible, opacity, fadeMs]);

  const { onLayout: onBarLayout, translateX, measured } = useBarTranslate(fill);
  const countdown = view.countdownS;
  useEffect(() => {
    if (countdown === null) {
      fill.setValue(0);
      return undefined;
    }
    const total = view.countdownTotalS ?? motion.skip.countdownS;
    const timing = Animated.timing(fill, {
      toValue: (total - countdown + 1) / total,
      duration: COUNTDOWN_TICK_MS,
      easing: (t: number) => t,
      useNativeDriver: NATIVE_DRIVER,
    });
    timing.start();
    return () => timing.stop();
  }, [countdown, view.countdownTotalS, fill]);

  if (!mounted || view.marker === null || view.kind === null) return null;

  const isNext = view.kind === 'next' && next !== null;
  const remainingS = Math.max(0, Math.ceil((view.marker.endMs - positionMs) / 1000));
  const label = isNext
    ? countdown === null
      ? copy.player.skip.next
      : copy.player.skip.nextIn(countdown)
    : countdown === null
      ? copy.player.skip.remaining(remainingS)
      : copy.player.skip.skipIn(countdown);
  const buttonText = isNext ? copy.player.skip.next : copy.player.skip.intro;
  const buttonName = isNext && next ? copy.player.skip.nextName(next.title) : buttonText;
  const progress = durationMs > 0 ? Math.min(100, Math.max(0, (positionMs / durationMs) * 100)) : 0;

  return (
    <Animated.View style={[styles.layer, { opacity }]} pointerEvents="box-none" testID="skip-prompt">
      <View style={styles.rail} pointerEvents="none" testID="skip-progress">
        <View style={[styles.railFill, { width: toPercent(progress) }]} />
      </View>
      <View style={styles.dock} pointerEvents="box-none">
        <Material path={null} style={styles.panel}>
          <View style={styles.body}>
            {isNext && next && (
              <View style={styles.thumb} testID="skip-next-thumb">
                <PlexImage path={next.thumb} width={THUMB_WIDTH} height={THUMB_HEIGHT} />
              </View>
            )}
            <View style={styles.column}>
              <Text style={styles.label} testID="skip-label">
                {label}
              </Text>
              {isNext && next && (
                <Text style={styles.title} numberOfLines={1} testID="skip-next-title">
                  {next.index === null ? next.title : `${next.index} · ${next.title}`}
                </Text>
              )}
              <DefaultFocus>
                <FocusablePressable
                  text={buttonText}
                  accessibilityLabel={buttonName}
                  onSelect={onSelect}
                  style={styles.button}
                  testID="skip-button"
                />
              </DefaultFocus>
            </View>
          </View>
          {countdown !== null && (
            <View style={styles.barClip} pointerEvents="none">
              <View style={styles.bar} onLayout={onBarLayout} testID="skip-countdown">
                <Animated.View style={[styles.barFill, { opacity: measured, transform: [{ translateX }] }]} />
              </View>
            </View>
          )}
        </Material>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  rail: {
    position: 'absolute',
    start: ux(layout.content.x),
    end: ux(layout.content.x),
    bottom: ux(layout.content.y),
    height: ux(card.progressHeight),
    borderRadius: ux(radius.pill),
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  railFill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  dock: {
    position: 'absolute',
    end: ux(layout.content.x),
    bottom: ux(BAR_BOTTOM),
    alignItems: 'flex-end',
  },
  panel: {
    borderRadius: ux(radius.xl),
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: ux(space.md),
  },
  thumb: {
    borderRadius: ux(radius.md),
    marginEnd: ux(space.md),
    overflow: 'hidden',
  },
  column: {
    alignItems: 'flex-start',
    maxWidth: ux(COLUMN_WIDTH),
  },
  label: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  title: {
    ...textStyle('label'),
    color: colors.text,
    marginTop: ux(space.xs),
  },
  button: {
    marginTop: ux(space.sm),
  },
  barClip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: ux(radius.xl),
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  bar: {
    height: ux(card.progressHeight),
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.accent,
  },
});

export default SkipPrompt;

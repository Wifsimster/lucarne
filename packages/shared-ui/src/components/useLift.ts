import { useEffect, useRef, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, focus, motion } from '../theme';
import { focusPace } from '../utils/focusPace';

const NATIVE_DRIVER = Platform.OS !== 'web';

export type PressRef = React.MutableRefObject<(() => void) | null>;

export function useTrailing(active: boolean, ms: number, enabled: boolean): boolean {
  const [trailing, setTrailing] = useState(false);
  const was = useRef(active);
  useEffect(() => {
    if (!enabled) return undefined;
    const lost = was.current && !active;
    was.current = active;
    if (active) {
      setTrailing(false);
      return undefined;
    }
    if (!lost) return undefined;
    setTrailing(true);
    const timer = setTimeout(() => setTrailing(false), ms);
    return () => clearTimeout(timer);
  }, [active, ms, enabled]);
  return trailing || (enabled && was.current && !active);
}

export function useLift(isFocused: boolean, focusedScale: number, pressRef?: PressRef, dimmed = false) {
  const { reduced } = useMotionPreference();
  const rest = isFocused ? focusedScale : 1;
  const restFade = dimmed && !isFocused ? focus.dim.opacity : 1;
  const lift = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(restFade)).current;
  const resting = useRef({ lift: 0, scale: 1, fade: restFade });

  useEffect(() => {
    const fast = !reduced && focusPace.isFast();
    const target = {
      lift: isFocused ? (fast ? resting.current.lift : 1) : 0,
      scale: rest,
      fade: restFade,
    };
    if (reduced) {
      resting.current = target;
      lift.setValue(target.lift);
      scale.setValue(target.scale);
      fade.setValue(target.fade);
      return undefined;
    }
    if (fast && !isFocused && resting.current.lift !== 0) lift.setValue(0);
    const values = [
      { value: lift, key: 'lift' as const },
      { value: scale, key: 'scale' as const },
      { value: fade, key: 'fade' as const },
    ];
    const changed = values.filter(({ key }) => !(fast && key === 'lift') && target[key] !== resting.current[key]);
    resting.current = target;
    if (changed.length === 0) return undefined;
    const duration = fast
      ? isFocused
        ? motion.focusFast.inMs
        : motion.focusFast.outMs
      : isFocused
        ? motion.focus.durationMs
        : motion.focusOut.durationMs;
    const curve = easing(fast ? motion.focusFast.easing : isFocused ? motion.focus.easing : motion.focusOut.easing);
    const timing = Animated.parallel(
      changed.map(({ value, key }) =>
        Animated.timing(value, {
          toValue: target[key],
          duration,
          easing: curve,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ),
    );
    timing.start();
    return () => timing.stop();
  }, [isFocused, reduced, lift, scale, fade, rest, restFade]);

  useEffect(() => {
    if (reduced || !isFocused || !focusPace.isFast() || resting.current.lift === 1) return undefined;
    let settle: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      resting.current = { ...resting.current, lift: 1 };
      settle = Animated.timing(lift, {
        toValue: 1,
        duration: motion.settle.durationMs,
        easing: easing(motion.settle.easing),
        useNativeDriver: NATIVE_DRIVER,
      });
      settle.start();
    }, motion.pace.settleMs);
    return () => {
      clearTimeout(timer);
      settle?.stop();
    };
  }, [isFocused, reduced, lift]);

  useEffect(() => {
    if (!pressRef) return undefined;
    let running: Animated.CompositeAnimation | null = null;
    pressRef.current = () => {
      if (reduced) return;
      running?.stop();
      const step = (toValue: number) =>
        Animated.timing(scale, {
          toValue,
          duration: motion.press.durationMs,
          easing: easing(motion.press.easing),
          useNativeDriver: NATIVE_DRIVER,
        });
      running = Animated.sequence([step(rest * focus.pressedScale), step(rest)]);
      running.start();
    };
    return () => {
      running?.stop();
      pressRef.current = null;
    };
  }, [reduced, scale, pressRef, rest]);

  return { lift, scale, fade };
}

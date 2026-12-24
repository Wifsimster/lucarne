import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { easing, motion } from '../theme';

const NATIVE_DRIVER = Platform.OS !== 'web';

export interface SheetMotion {
  value: Animated.Value;
  slide: number;
}

const STILL: SheetMotion = { value: new Animated.Value(1), slide: 0 };

const SheetMotionContext = createContext<SheetMotion>(STILL);

export const useSheetMotion = (): SheetMotion => useContext(SheetMotionContext);

export const sheetTiming = (reduced: boolean, closing: boolean) => ({
  durationMs: reduced ? motion.reduced.crossfadeMs : closing ? motion.sheet.closeMs : motion.panel.durationMs,
  slide: reduced ? motion.reduced.slide : closing ? motion.sheet.closeSlide : motion.panel.slide,
  easing: closing ? motion.sheet.easing : motion.panel.easing,
});

type SheetElement = React.ReactElement<{ active?: boolean }>;

interface SheetPresenceProps {
  children: React.ReactNode;
}

export default function SheetPresence({ children }: SheetPresenceProps) {
  const { reduced } = useMotionPreference();
  const open = React.isValidElement(children);
  const last = useRef<SheetElement | null>(open ? (children as SheetElement) : null);
  if (open) last.current = children as SheetElement;
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const value = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    } else if (last.current === null) {
      return undefined;
    } else {
      setClosing(true);
    }
    const timing = sheetTiming(reduced, !open);
    const animation = Animated.timing(value, {
      toValue: open ? 1 : 0,
      duration: timing.durationMs,
      easing: easing(timing.easing),
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    const timer = open
      ? null
      : setTimeout(() => {
          last.current = null;
          setMounted(false);
          setClosing(false);
        }, timing.durationMs);
    return () => {
      animation.stop();
      if (timer !== null) clearTimeout(timer);
    };
  }, [open, reduced, value]);

  if (!mounted || last.current === null) return null;
  const element = closing || !open ? React.cloneElement(last.current, { active: false }) : last.current;
  const slide = sheetTiming(reduced, closing || !open).slide;
  return <SheetMotionContext.Provider value={{ value, slide }}>{element}</SheetMotionContext.Provider>;
}

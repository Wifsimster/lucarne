import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  SpatialNavigationFocusableView,
  SpatialNavigationNode,
  type SpatialNavigationNodeRef,
} from 'react-tv-space-navigation';
import { NON_LETTER, type LetterStart } from '@lucarne/plex';
import { copy } from '../copy';
import { colors, layout, motion, radius, textStyle, typeScale, ux } from '../theme';
import { TOP_BAR_BOTTOM } from './TopBar';

const RAIL_HEIGHT = layout.screen.height - TOP_BAR_BOTTOM - layout.safeArea.y;

export const railStep = (count: number): number =>
  Math.min(layout.letterRail.step, Math.floor(RAIL_HEIGHT / Math.max(1, count)));

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface RailLetterProps {
  start: LetterStart;
  step: number;
  current: boolean;
  onFocus: (start: LetterStart) => void;
  onBlur: (start: LetterStart) => void;
  onSelect: (start: LetterStart) => void;
  bind: (letter: string, node: SpatialNavigationNodeRef | null) => void;
}

const RailLetter = React.memo(({ start, step, current, onFocus, onBlur, onSelect, bind }: RailLetterProps) => {
  const { letter } = start;
  const nodeRef = useCallback((node: SpatialNavigationNodeRef | null) => bind(letter, node), [bind, letter]);
  return (
    <SpatialNavigationFocusableView
      ref={nodeRef}
      onFocus={() => onFocus(start)}
      onBlur={() => onBlur(start)}
      onSelect={() => onSelect(start)}
      style={{ ...styles.entry, height: ux(step) }}
      viewProps={{
        testID: `rail-${letter}`,
        accessibilityLabel: letter === NON_LETTER ? copy.library.letters.other : copy.library.letters.letter(letter),
        accessibilityState: { selected: current },
        ...webProps,
      }}>
      {({ isFocused }) => (
        <View style={[styles.pill, { height: ux(step) }, isFocused && styles.pillFocused]}>
          <Text
            style={[styles.letter, isFocused ? styles.letterFocused : current ? styles.letterCurrent : null]}
            testID={isFocused ? 'rail-focused' : undefined}>
            {letter}
          </Text>
        </View>
      )}
    </SpatialNavigationFocusableView>
  );
});

interface LetterRailProps {
  letters: readonly LetterStart[];
  current: string | null;
  onMove: (start: LetterStart) => void;
  onFollow: (start: LetterStart) => void;
  onPick: (start: LetterStart) => void;
  onLeave: () => void;
}

export default function LetterRail({ letters, current, onMove, onFollow, onPick, onLeave }: LetterRailProps) {
  const nodes = useRef(new Map<string, SpatialNavigationNodeRef>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inside = useRef(false);
  const held = useRef<string | null>(null);
  const currentRef = useRef(current);
  currentRef.current = current;
  const step = useMemo(() => railStep(letters.length), [letters.length]);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const bind = useCallback((letter: string, node: SpatialNavigationNodeRef | null) => {
    if (node) nodes.current.set(letter, node);
    else nodes.current.delete(letter);
  }, []);

  const blurLetter = useCallback(
    (start: LetterStart) => {
      if (held.current === start.letter) held.current = null;
      void Promise.resolve().then(() => {
        if (held.current !== null || !inside.current) return;
        inside.current = false;
        cancel();
        onLeave();
      });
    },
    [cancel, onLeave],
  );

  const focusLetter = useCallback(
    (start: LetterStart) => {
      held.current = start.letter;
      if (!inside.current) {
        inside.current = true;
        const target = currentRef.current === null ? undefined : nodes.current.get(currentRef.current);
        if (target && start.letter !== currentRef.current) {
          inside.current = false;
          void Promise.resolve().then(() => target.focus());
        }
        return;
      }
      cancel();
      onMove(start);
      timer.current = setTimeout(() => {
        timer.current = null;
        onFollow(start);
      }, motion.letter.followMs);
    },
    [cancel, onMove, onFollow],
  );

  const pick = useCallback(
    (start: LetterStart) => {
      cancel();
      onPick(start);
    },
    [cancel, onPick],
  );

  return (
    <SpatialNavigationNode orientation="vertical">
      <View style={styles.rail} testID="letter-rail" accessibilityLabel={copy.library.letters.label}>
        {letters.map((start) => (
          <RailLetter
            key={start.letter}
            start={start}
            step={step}
            current={start.letter === current}
            onFocus={focusLetter}
            onBlur={blurLetter}
            onSelect={pick}
            bind={bind}
          />
        ))}
      </View>
    </SpatialNavigationNode>
  );
}

const PILL_WIDTH = typeScale.meta.lineHeight + layout.focusInset;

const styles = StyleSheet.create({
  rail: {
    position: 'absolute',
    left: ux(layout.letterRail.left),
    top: 0,
    width: ux(layout.letterRail.width),
    height: ux(RAIL_HEIGHT),
    justifyContent: 'center',
  },
  entry: {
    alignItems: 'center',
  },
  pill: {
    width: ux(PILL_WIDTH),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ux(radius.sm),
  },
  pillFocused: {
    backgroundColor: colors.focusFill,
  },
  letter: {
    ...textStyle('meta'),
    color: colors.textSubtle,
  },
  letterCurrent: {
    color: colors.accent,
  },
  letterFocused: {
    color: colors.onFocusFill,
  },
});

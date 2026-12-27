import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import {
  DefaultFocus,
  SpatialNavigationFocusableView,
  SpatialNavigationView,
  type SpatialNavigationNodeRef,
} from 'react-tv-space-navigation';
import RemoteControlManager from '../app/remote-control/RemoteControlManager';
import { SupportedKeys } from '../app/remote-control/SupportedKeys';
import { copy } from '../copy';
import { colors, focus, layout, radius, SEMIBOLD_FAMILY, textStyle, ux } from '../theme';
import {
  ACTION_KEYS,
  ACTION_SPAN,
  KEY_ROWS,
  applyAction,
  applyLetter,
  isAction,
  isRightmost,
  keyEnabled,
  webKeyToToken,
  webWindow,
  type ActionKey,
  type WebKeyEvent,
} from './searchKeys';
import FocusRing from './FocusRing';
import { useLift } from './useLift';

const { key: KEY } = layout.search;
const WIDE_WIDTH = ACTION_SPAN * KEY.width + (ACTION_SPAN - 1) * KEY.gap;
const FIRST_KEY = 'A';
const ACTION_RANGES: Record<ActionKey, [number, number]> = {
  space: [0, ACTION_SPAN - 1],
  delete: [ACTION_SPAN, 2 * ACTION_SPAN - 1],
  clear: [2 * ACTION_SPAN, 3 * ACTION_SPAN - 1],
};

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface KeyBodyProps {
  label: string;
  isFocused: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
  width: number;
}

function KeyBody({ label, isFocused, pressRef, width }: KeyBodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  return (
    <Animated.View
      style={[styles.key, { width: ux(width) }, isFocused && styles.keyFocused, { transform: [{ scale }] }]}>
      <Text style={[styles.label, isFocused ? styles.labelFocused : styles.labelIdle]}>{label}</Text>
      {isFocused && <FocusRing radius={radius.lg} />}
    </Animated.View>
  );
}

interface KeyProps {
  token: string;
  label: string;
  name: string;
  width: number;
  indexRange?: [number, number];
  defaultFocus?: boolean;
  onPress: (token: string) => void;
  onKeyFocus: (token: string) => void;
  onKeyBlur: (token: string) => void;
  register: (token: string, ref: SpatialNavigationNodeRef | null) => void;
}

const Key = React.memo(
  ({ token, label, name, width, indexRange, defaultFocus, onPress, onKeyFocus, onKeyBlur, register }: KeyProps) => {
    const pressRef = useRef<(() => void) | null>(null);
    const select = useCallback(() => {
      pressRef.current?.();
      onPress(token);
    }, [onPress, token]);
    const setRef = useCallback((node: SpatialNavigationNodeRef | null) => register(token, node), [register, token]);
    const node = (
      <SpatialNavigationFocusableView
        ref={setRef}
        indexRange={indexRange}
        onSelect={select}
        onFocus={() => onKeyFocus(token)}
        onBlur={() => onKeyBlur(token)}
        viewProps={{ testID: `key-${token}`, accessibilityLabel: name, ...webProps }}>
        {({ isFocused }) => <KeyBody label={label} isFocused={isFocused} pressRef={pressRef} width={width} />}
      </SpatialNavigationFocusableView>
    );
    return defaultFocus ? <DefaultFocus>{node}</DefaultFocus> : node;
  },
);

interface OffKeyProps {
  label: string;
  name: string;
  width: number;
  token: string;
}

const OffKey = React.memo(({ label, name, width, token }: OffKeyProps) => (
  <View
    accessible
    accessibilityRole="button"
    accessibilityLabel={name}
    accessibilityState={{ disabled: true }}
    testID={`key-${token}`}
    style={[styles.key, styles.keyOff, { width: ux(width) }]}>
    <Text style={[styles.label, styles.labelOff]}>{label}</Text>
  </View>
));

export interface SearchKeyboardProps {
  value: string;
  onChange: (value: string) => void;
  onFocusLeaveRight?: () => void;
  focusKey?: string | number;
  active?: boolean;
  defaultToken?: string;
}

export default function SearchKeyboard({
  value,
  onChange,
  onFocusLeaveRight,
  focusKey,
  active = true,
  defaultToken = FIRST_KEY,
}: SearchKeyboardProps) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onLeaveRef = useRef(onFocusLeaveRight);
  onLeaveRef.current = onFocusLeaveRight;

  const refs = useRef(new Map<string, SpatialNavigationNodeRef>());
  const focusedRef = useRef<string | null>(null);
  const lastKeyRef = useRef<string>(FIRST_KEY);
  const replacingRef = useRef(false);
  const wantedRef = useRef<string | null>(null);
  const settledRef = useRef<string | null>(FIRST_KEY);
  const eventRef = useRef(false);

  const register = useCallback((token: string, node: SpatialNavigationNodeRef | null) => {
    if (node) refs.current.set(token, node);
    else refs.current.delete(token);
  }, []);

  const onKeyFocus = useCallback((token: string) => {
    if (!eventRef.current) settledRef.current = token;
    focusedRef.current = token;
    lastKeyRef.current = token;
  }, []);

  const onKeyBlur = useCallback((token: string) => {
    if (replacingRef.current) return;
    if (focusedRef.current === token) focusedRef.current = null;
  }, []);

  const grab = useCallback((token: string) => {
    focusedRef.current = token;
    lastKeyRef.current = token;
    settledRef.current = token;
    refs.current.get(token)?.focus();
  }, []);

  const commit = useCallback((next: string) => {
    if (next === valueRef.current) return;
    valueRef.current = next;
    onChangeRef.current(next);
  }, []);

  const press = useCallback(
    (token: string) => {
      const current = valueRef.current;
      commit(isAction(token) ? applyAction(current, token) : applyLetter(current, token));
    },
    [commit],
  );

  const enabled = useMemo(() => ACTION_KEYS.filter((action) => keyEnabled(action, value)), [value]);
  const enabledSignature = enabled.join('|');
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const signatureRef = useRef(enabledSignature);
  if (signatureRef.current !== enabledSignature) {
    signatureRef.current = enabledSignature;
    replacingRef.current = true;
    wantedRef.current = focusedRef.current;
  }

  useEffect(() => {
    replacingRef.current = false;
    const focused = wantedRef.current;
    wantedRef.current = null;
    if (focused === null || !isAction(focused)) return;
    grab(enabledRef.current.includes(focused) ? focused : FIRST_KEY);
  }, [enabledSignature, grab]);

  const lastFocusRequest = useRef(focusKey);
  useEffect(() => {
    if (lastFocusRequest.current === focusKey) return;
    lastFocusRequest.current = focusKey;
    grab(refs.current.has(lastKeyRef.current) ? lastKeyRef.current : FIRST_KEY);
  }, [focusKey, grab]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (key: SupportedKeys) => {
      const before = settledRef.current;
      eventRef.current = true;
      void Promise.resolve().then(() => {
        eventRef.current = false;
        settledRef.current = focusedRef.current;
        if (key === SupportedKeys.Right && before !== null && isRightmost(before, enabledRef.current)) {
          onLeaveRef.current?.();
        }
      });
    };
    RemoteControlManager.addKeydownListener(onKey);
    return () => RemoteControlManager.removeKeydownListener(onKey);
  }, [active]);

  useEffect(() => {
    const web = webWindow();
    if (!web || !active) return undefined;
    const onKeyDown = (event: WebKeyEvent) => {
      const token = webKeyToToken(event);
      if (token === null) return;
      if (token === 'delete' && valueRef.current === '') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      press(token);
    };
    web.addEventListener('keydown', onKeyDown, true);
    return () => web.removeEventListener('keydown', onKeyDown, true);
  }, [active, press]);

  const names: Record<ActionKey, { label: string; name: string }> = copy.search.keys;

  return (
    <SpatialNavigationView direction="vertical" alignInGrid style={styles.board}>
      {KEY_ROWS.map((row) => (
        <SpatialNavigationView key={row} direction="horizontal" style={styles.row}>
          {row.split('').map((letter) => (
            <Key
              key={letter}
              token={letter}
              label={letter}
              name={letter}
              width={KEY.width}
              defaultFocus={letter === defaultToken}
              onPress={press}
              onKeyFocus={onKeyFocus}
              onKeyBlur={onKeyBlur}
              register={register}
            />
          ))}
        </SpatialNavigationView>
      ))}
      <SpatialNavigationView key={enabledSignature} direction="horizontal" style={styles.row}>
        {ACTION_KEYS.map((action) => {
          return enabled.includes(action) ? (
            <Key
              key={action}
              token={action}
              label={names[action].label}
              name={names[action].name}
              width={WIDE_WIDTH}
              indexRange={ACTION_RANGES[action]}
              onPress={press}
              onKeyFocus={onKeyFocus}
              onKeyBlur={onKeyBlur}
              register={register}
            />
          ) : (
            <OffKey
              key={action}
              token={action}
              label={names[action].label}
              name={names[action].name}
              width={WIDE_WIDTH}
            />
          );
        })}
      </SpatialNavigationView>
    </SpatialNavigationView>
  );
}

const styles = StyleSheet.create({
  board: {
    gap: ux(KEY.gap),
  },
  row: {
    gap: ux(KEY.gap),
  },
  key: {
    height: ux(KEY.height),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyFocused: {
    backgroundColor: colors.focusFill,
  },
  keyOff: {
    opacity: 0.5,
  },
  label: {
    ...textStyle('label'),
    fontFamily: SEMIBOLD_FAMILY,
    textAlign: 'center',
  },
  labelIdle: {
    color: colors.text,
  },
  labelFocused: {
    color: colors.onFocusFill,
  },
  labelOff: {
    color: colors.textSubtle,
  },
});

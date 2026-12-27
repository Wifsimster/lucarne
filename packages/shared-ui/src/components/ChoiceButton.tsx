import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { SpatialNavigationFocusableView, type SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import { colors, focus, layout, radius, space, textStyle, ux } from '../theme';
import FocusRing from './FocusRing';
import { CheckIcon } from './icons';
import { useLift } from './useLift';

interface ChoiceButtonProps {
  text: string;
  selected: boolean;
  onSelect: () => void;
  onFocus?: () => void;
  variant: 'tab' | 'chip';
  toggle?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  icon?: (color: string) => React.ReactNode;
  nodeRef?: (node: SpatialNavigationNodeRef | null) => void;
}

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface ChoiceBodyProps {
  text: string;
  selected: boolean;
  variant: 'tab' | 'chip';
  isFocused: boolean;
  toggle: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
  icon?: (color: string) => React.ReactNode;
}

const CHECK_SIZE = 28;

const labelIdleColor = (variant: 'tab' | 'chip') => (variant === 'chip' ? colors.textSubtle : colors.textMuted);

function ChoiceBody({ text, selected, variant, isFocused, toggle, pressRef, icon }: ChoiceBodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  const labelColor = isFocused ? colors.onFocusFill : selected ? colors.text : labelIdleColor(variant);
  return (
    <Animated.View
      collapsable={false}
      style={[
        styles.button,
        variant === 'chip' && styles.chip,
        selected && (variant === 'chip' ? styles.chipSelected : styles.tabSelected),
        isFocused && styles.buttonFocused,
        { transform: [{ scale }] },
      ]}>
      {icon?.(labelColor)}
      {toggle && selected && <CheckIcon size={CHECK_SIZE} color={labelColor} />}
      <Text style={[styles.label, { color: labelColor }, (icon || (toggle && selected)) && styles.labelWithIcon]}>
        {text}
      </Text>
      {isFocused && <FocusRing radius={radius.lg} />}
    </Animated.View>
  );
}

const ChoiceButton = React.memo(
  ({
    text,
    selected,
    onSelect,
    onFocus,
    variant,
    toggle = false,
    testID,
    accessibilityLabel,
    icon,
    nodeRef,
  }: ChoiceButtonProps) => {
    const pressRef = useRef<(() => void) | null>(null);
    const select = useCallback(() => {
      pressRef.current?.();
      onSelect();
    }, [onSelect]);
    return (
      <SpatialNavigationFocusableView
        ref={nodeRef}
        onSelect={select}
        onFocus={onFocus}
        style={styles.node}
        viewProps={{
          testID,
          accessibilityLabel: accessibilityLabel ?? text,
          accessibilityState: { selected },
          ...webProps,
        }}>
        {({ isFocused }) => (
          <ChoiceBody
            text={text}
            selected={selected}
            variant={variant}
            isFocused={isFocused}
            toggle={toggle}
            pressRef={pressRef}
            icon={icon}
          />
        )}
      </SpatialNavigationFocusableView>
    );
  },
);

const styles = StyleSheet.create({
  node: {
    flexShrink: 0,
  },
  button: {
    height: ux(layout.buttonHeight),
    paddingHorizontal: ux(space.md),
    borderRadius: ux(radius.lg),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    backgroundColor: colors.surfaceRaised,
  },
  buttonFocused: {
    backgroundColor: colors.focusFill,
  },
  tabSelected: {
    backgroundColor: colors.control,
  },
  chipSelected: {
    backgroundColor: colors.border,
  },
  label: {
    ...textStyle('label'),
  },
  labelWithIcon: {
    marginLeft: ux(space.xs),
  },
});

export default ChoiceButton;

import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { SpatialNavigationFocusableView, type SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import { card, colors, focus, layout, radius, space, textStyle, ux } from '../theme';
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

const labelSelectedColor = (variant: 'tab' | 'chip') => (variant === 'chip' ? colors.accent : colors.text);
const labelIdleColor = (variant: 'tab' | 'chip') => (variant === 'chip' ? colors.textSubtle : colors.textMuted);

function ChoiceBody({ text, selected, variant, isFocused, toggle, pressRef, icon }: ChoiceBodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  const labelColor = isFocused ? colors.onFocusFill : selected ? labelSelectedColor(variant) : labelIdleColor(variant);
  return (
    <Animated.View
      collapsable={false}
      style={[
        styles.button,
        variant === 'chip' && styles.chip,
        isFocused && styles.buttonFocused,
        selected && (toggle || !isFocused) && styles.underline,
        { transform: [{ scale }] },
      ]}>
      {icon?.(labelColor)}
      <Text style={[styles.label, { color: labelColor }, icon && styles.labelWithIcon]}>{text}</Text>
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
    borderBottomWidth: ux(card.progressHeight),
    borderBottomColor: 'transparent',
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
  underline: {
    borderBottomColor: colors.accent,
  },
  label: {
    ...textStyle('label'),
  },
  labelWithIcon: {
    marginLeft: ux(space.xs),
  },
});

export default ChoiceButton;

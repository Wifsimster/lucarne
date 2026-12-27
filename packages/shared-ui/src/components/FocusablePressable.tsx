import React, { useCallback, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, ViewStyle } from 'react-native';
import { SpatialNavigationFocusableView } from 'react-tv-space-navigation';
import { colors, focus, layout, radius, space, textStyle, ux } from '../theme';
import FocusRing from './FocusRing';
import { useLift } from './useLift';

export type Surface = 'plain' | 'image';

interface FocusablePressableProps {
  text: string;
  onSelect: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Placement du bouton (marges, position) : porté par le nœud focusable lui-même. */
  style?: ViewStyle;
  testID?: string;
  surface?: Surface;
  /** Nom lu par le lecteur d'écran, si le libellé visible ne suffit pas. Doit contenir `text`. */
  accessibilityLabel?: string;
}

// Sur le web, le nœud de react-tv-space-navigation est un <button> natif : on le sort de l'ordre
// de tabulation pour qu'un seul focus existe, celui de la télécommande (flèches, Entrée, Retour).
// Sans ça, Tab pose un second focus, ailleurs, et Entrée active les deux boutons à la fois.
// Un clic souris ne lui donne pas non plus le focus du navigateur (sinon Entrée cliquerait ce
// bouton en plus de celui qui a le focus de la télécommande) ; le clic reste porté par onClick.
const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

interface ButtonBodyProps {
  text: string;
  surface: Surface;
  isFocused: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
}

function ButtonBody({ text, surface, isFocused, pressRef }: ButtonBodyProps) {
  const { scale } = useLift(isFocused, focus.scaleButton, pressRef);
  return (
    <Animated.View
      collapsable={false}
      style={[
        styles.button,
        surface === 'image' ? styles.onImage : styles.onPlain,
        isFocused && styles.buttonFocused,
        { transform: [{ scale }] },
      ]}>
      <Text style={[styles.label, isFocused ? styles.labelFocused : styles.labelIdle]}>{text}</Text>
      {isFocused && <FocusRing radius={radius.lg} />}
    </Animated.View>
  );
}

const FocusablePressable = React.memo(
  ({
    text,
    onSelect,
    onFocus,
    onBlur,
    style,
    testID,
    surface = 'plain',
    accessibilityLabel,
  }: FocusablePressableProps) => {
    const pressRef = useRef<(() => void) | null>(null);
    const select = useCallback(() => {
      pressRef.current?.();
      onSelect();
    }, [onSelect]);
    return (
      <SpatialNavigationFocusableView
        onSelect={select}
        onFocus={onFocus}
        onBlur={onBlur}
        style={StyleSheet.flatten([styles.node, style])}
        viewProps={{ testID, accessibilityLabel: accessibilityLabel ?? text, ...webProps }}>
        {({ isFocused }) => <ButtonBody text={text} surface={surface} isFocused={isFocused} pressRef={pressRef} />}
      </SpatialNavigationFocusableView>
    );
  },
);

const styles = StyleSheet.create({
  // L'alignement revient au parent (alignItems) : le bouton ne s'impose ni en haut d'une rangée,
  // ni à gauche d'une colonne.
  node: {
    flexShrink: 0,
    maxWidth: '100%',
  },
  button: {
    height: ux(layout.buttonHeight),
    paddingHorizontal: ux(space.lg),
    borderRadius: ux(radius.lg),
    alignItems: 'center',
    justifyContent: 'center',
  },
  onPlain: {
    backgroundColor: colors.surfaceRaised,
  },
  onImage: {
    backgroundColor: colors.control,
  },
  buttonFocused: {
    backgroundColor: colors.focusFill,
  },
  label: {
    ...textStyle('label'),
    textAlign: 'center',
  },
  labelIdle: {
    color: colors.text,
  },
  labelFocused: {
    color: colors.onFocusFill,
  },
});

export default FocusablePressable;

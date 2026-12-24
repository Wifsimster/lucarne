import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { space, ux } from '../theme';

// Logotype sur fond sombre, copié de docs/identite/logo/lucarne-logo.png par `yarn theme` (1222×244).
// Le PNG est recadré sans marge : son bord gauche est celui de la marque, aligné sur x = 120.
const LOGO = require('../assets/images/lucarne-logo.png');
const RATIO = 1222 / 244;
// Largeur minimale du logotype, en ux (systeme-visuel.md, « Logo »).
const MIN_WIDTH = 160;

interface LogoProps {
  /** Hauteur en ux. Le logotype ne descend pas sous 160 ux de large (systeme-visuel.md). */
  height?: number;
}

export default function Logo({ height = space.xl }: LogoProps) {
  const h = Math.max(height, MIN_WIDTH / RATIO);
  return (
    <Image
      source={LOGO}
      accessible
      accessibilityRole="image"
      accessibilityLabel="lucarne"
      style={[styles.logo, { height: ux(h), width: ux(h * RATIO) }]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  logo: { alignSelf: 'flex-start' },
});

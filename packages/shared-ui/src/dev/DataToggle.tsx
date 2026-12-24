import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { colors, radius, space, textStyle, ux } from '../theme';
import { currentDataset, Dataset, DATASETS, selectDataset } from './donnees';

const LABELS: Record<Dataset, string> = { demo: 'Démo', pire: 'Pire cas' };

/**
 * Sélecteur « Démo / Pire cas » du développement web (skill break-ui). Hors de la navigation
 * à la télécommande : il se clique à la souris et recharge la page avec `?donnees=`.
 * Rien n'est rendu en production ni hors du web.
 */
export default function DataToggle() {
  if (!__DEV__ || Platform.OS !== 'web') return null;
  const active = currentDataset();
  return (
    <View style={styles.bar}>
      <View style={styles.track} accessibilityLabel="Jeu de données (développement)">
        {DATASETS.map((dataset) => (
          <Text
            key={dataset}
            accessibilityRole="link"
            aria-current={dataset === active ? 'page' : undefined}
            onPress={() => selectDataset(dataset)}
            style={[styles.segment, dataset === active && styles.segmentActive]}>
            {LABELS[dataset]}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    ...StyleSheet.absoluteFillObject,
    pointerEvents: 'box-none',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: ux(space.xs),
  },
  track: {
    flexDirection: 'row',
    gap: ux(space.xs),
    padding: ux(space.xs),
    borderRadius: ux(radius.pill),
    backgroundColor: colors.surfaceRaised,
  },
  segment: {
    ...textStyle('meta'),
    color: colors.textMuted,
    paddingHorizontal: ux(space.sm),
    borderRadius: ux(radius.pill),
  },
  segmentActive: {
    backgroundColor: colors.focusFill,
    color: colors.onFocusFill,
  },
});

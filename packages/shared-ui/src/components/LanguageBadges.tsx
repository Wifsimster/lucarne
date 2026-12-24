import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LanguageBadge } from '../plex/languageBadges';
import { colors, radius, space, textStyle, ux } from '../theme';

interface LanguageBadgesProps {
  badges: readonly LanguageBadge[];
  style?: StyleProp<ViewStyle>;
  raised?: boolean;
}

const LanguageBadges = React.memo(({ badges, style, raised = false }: LanguageBadgesProps) => {
  if (badges.length === 0) return null;
  return (
    <View
      style={[styles.row, style]}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="language-badges">
      {badges.map((badge) => (
        <View
          key={badge}
          style={[styles.chip, badge === 'VF' ? styles.chipAccent : raised ? styles.chipRaised : styles.chipScrim]}>
          <Text style={[styles.text, badge === 'VF' ? styles.textAccent : styles.textScrim]}>{badge}</Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: ux(space.xs),
  },
  chip: {
    paddingHorizontal: ux(space.xs),
    borderRadius: ux(radius.sm),
  },
  chipAccent: {
    backgroundColor: colors.accent,
  },
  chipRaised: {
    backgroundColor: colors.surfaceRaised,
  },
  chipScrim: {
    backgroundColor: colors.scrim,
  },
  text: {
    ...textStyle('meta'),
  },
  textAccent: {
    color: colors.onAccent,
  },
  textScrim: {
    color: colors.text,
  },
});

export default LanguageBadges;

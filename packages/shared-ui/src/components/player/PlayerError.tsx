import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DefaultFocus } from 'react-tv-space-navigation';
import FocusablePressable from '../FocusablePressable';
import { copy } from '../../copy';
import { colors, layout, space, textStyle, ux } from '../../theme';

interface PlayerErrorProps {
  onBack: () => void;
  title?: string;
  lines?: readonly string[];
}

export default function PlayerError({ onBack, title = copy.player.unreadable, lines = [] }: PlayerErrorProps) {
  return (
    <View style={styles.container} testID="player-error">
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {lines.map((line) => (
        <Text key={line} style={styles.detail} testID="player-error-detail">
          {line}
        </Text>
      ))}
      <DefaultFocus>
        <FocusablePressable text={copy.player.back} onSelect={onBack} />
      </DefaultFocus>
    </View>
  );
}

const TEXT_COLUMNS = 7;
const textWidth = TEXT_COLUMNS * layout.grid.column + (TEXT_COLUMNS - 1) * layout.grid.gutter;

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingHorizontal: ux(layout.content.x),
    paddingVertical: ux(layout.content.y),
    gap: ux(space.lg),
    zIndex: 10,
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
    maxWidth: ux(textWidth),
  },
  detail: {
    ...textStyle('body'),
    color: colors.textMuted,
    maxWidth: ux(textWidth),
  },
});

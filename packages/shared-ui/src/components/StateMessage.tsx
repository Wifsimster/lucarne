import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DefaultFocus, SpatialNavigationView } from 'react-tv-space-navigation';
import { colors, layout, space, textStyle, ux } from '../theme';
import FocusablePressable from './FocusablePressable';

const TEXT_COLUMNS = 7;
const textWidth = TEXT_COLUMNS * layout.grid.column + (TEXT_COLUMNS - 1) * layout.grid.gutter;
const BOX_WIDTH = textWidth + layout.content.x * 2;

export interface StateAction {
  label: string;
  onSelect: () => void;
  onFocus?: () => void;
  testID?: string;
}

interface StateMessageProps {
  title?: string;
  body?: string;
  actions?: readonly StateAction[];
  testID?: string;
}

export default function StateMessage({ title, body, actions = [], testID }: StateMessageProps) {
  return (
    <View style={styles.box} testID={testID}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {actions.length > 0 && (
        <SpatialNavigationView direction="horizontal" style={styles.actions}>
          {actions.map((action, index) => {
            const button = (
              <FocusablePressable
                key={action.label}
                text={action.label}
                onSelect={action.onSelect}
                onFocus={action.onFocus}
                testID={action.testID}
              />
            );
            return index === 0 ? <DefaultFocus key={action.label}>{button}</DefaultFocus> : button;
          })}
        </SpatialNavigationView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: ux(layout.content.x),
    paddingVertical: ux(space.xl),
    maxWidth: ux(BOX_WIDTH),
    gap: ux(space.md),
    alignItems: 'flex-start',
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  body: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: ux(space.md),
    marginTop: ux(space.sm),
  },
});

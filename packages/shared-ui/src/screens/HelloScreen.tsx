import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot } from 'react-tv-space-navigation';
import FocusablePressable from '../components/FocusablePressable';
import Logo from '../components/Logo';
import type { HelloCopy } from '../copy';
import { helloCopy } from '../dev/donnees';
import { colors, layout, space, textStyle, ux } from '../theme';

const TEXT_COLUMNS = 6;
const textWidth = TEXT_COLUMNS * layout.grid.column + (TEXT_COLUMNS - 1) * layout.grid.gutter;

interface HelloViewProps {
  content: HelloCopy;
  onStart: () => void;
}

export function HelloView({ content, onStart }: HelloViewProps) {
  return (
    <SpatialNavigationRoot>
      <View style={styles.screen} testID="hello-screen">
        <View style={styles.header}>
          <Logo />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} accessibilityRole="header">
            {content.title}
          </Text>
          <Text style={styles.text}>{content.body}</Text>
          <DefaultFocus>
            <FocusablePressable text={content.start} onSelect={onStart} testID="hello-start" />
          </DefaultFocus>
        </View>
      </View>
    </SpatialNavigationRoot>
  );
}

interface HelloScreenProps {
  navigation?: { navigate: (route: 'Connexion') => void };
}

export default function HelloScreen({ navigation }: HelloScreenProps = {}) {
  return <HelloView content={helloCopy()} onStart={() => navigation?.navigate('Connexion')} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: ux(layout.content.x),
    paddingVertical: ux(layout.content.y),
  },
  header: {
    height: ux(space.xxl + space.xl),
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
    maxWidth: ux(textWidth),
    gap: ux(space.lg),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  text: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
});

import React, { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DefaultFocus, SpatialNavigationRoot, SpatialNavigationView } from 'react-tv-space-navigation';
import { usePlex } from '../plex/PlexProvider';
import { useNavigation } from '@react-navigation/native';
import { useContrastPreference, useMotionPreference } from '../accessibility/AccessibilityProvider';
import FocusablePressable from '../components/FocusablePressable';
import Logo from '../components/Logo';
import { copy } from '../copy';
import { colors, layout, space, textStyle, ux } from '../theme';

const TEXT_COLUMNS = 7;
const textWidth = TEXT_COLUMNS * layout.grid.column + (TEXT_COLUMNS - 1) * layout.grid.gutter;

interface SettingsViewProps {
  serverName?: string;
  onBack: () => void;
}

const stateLabel = (label: string, on: boolean): string => `${label} : ${on ? copy.settings.on : copy.settings.off}`;

export function SettingsView({ onBack, serverName }: SettingsViewProps) {
  const motion = useMotionPreference();
  const contrast = useContrastPreference();
  const toggleMotion = useCallback(() => motion.setSetting(!motion.setting), [motion]);
  const toggleContrast = useCallback(() => contrast.setSetting(!contrast.setting), [contrast]);
  return (
    <SpatialNavigationRoot>
      <View style={styles.screen} testID="settings-screen">
        <View style={styles.header}>
          <Logo />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} accessibilityRole="header">
            {copy.settings.title}
          </Text>
          {!!serverName && (
            <Text style={styles.help} testID="settings-server">
              {copy.settings.server(serverName)}
            </Text>
          )}
          <SpatialNavigationView direction="vertical" style={styles.list}>
            <View style={styles.item}>
              <DefaultFocus>
                <FocusablePressable
                  text={stateLabel(copy.settings.motion.label, motion.reduced)}
                  onSelect={toggleMotion}
                  testID="settings-motion"
                />
              </DefaultFocus>
              <Text style={styles.help}>{copy.settings.motion.help}</Text>
            </View>
            <View style={styles.item}>
              <FocusablePressable
                text={stateLabel(copy.settings.contrast.label, contrast.enhanced)}
                onSelect={toggleContrast}
                testID="settings-contrast"
              />
              <Text style={styles.help}>{copy.settings.contrast.help}</Text>
            </View>
            <FocusablePressable text={copy.settings.back} onSelect={onBack} testID="settings-back" />
          </SpatialNavigationView>
        </View>
      </View>
    </SpatialNavigationRoot>
  );
}

export default function SettingsScreen() {
  const navigation = useNavigation();
  const onBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);
  const { session } = usePlex();
  return <SettingsView onBack={onBack} serverName={session?.server.name} />;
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
  list: {
    gap: ux(space.lg),
    alignItems: 'flex-start',
  },
  item: {
    gap: ux(space.xs),
    alignItems: 'flex-start',
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  help: {
    ...textStyle('body'),
    color: colors.textMuted,
  },
});

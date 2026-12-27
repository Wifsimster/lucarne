import React, { useCallback, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  DefaultFocus,
  SpatialNavigationRoot,
  SpatialNavigationScrollView,
  SpatialNavigationView,
} from 'react-tv-space-navigation';
import { useNavigation } from '@react-navigation/native';
import { useContrastPreference, useMotionPreference } from '../accessibility/AccessibilityProvider';
import Logo from '../components/Logo';
import SettingRow, { SETTING_ROW_HEIGHT } from '../components/SettingRow';
import { copy } from '../copy';
import { APP_VERSION, defaultDevice } from '../plex/device';
import { usePlex } from '../plex/PlexProvider';
import {
  nextChoice,
  QUALITY_CHOICES,
  SEEK_CHOICES,
  setPreference,
  usePreferences,
  type Preferences,
} from '../settings/preferences';
import { useUpdate, type UpdateContextValue } from '../update/UpdateProvider';
import { colors, focus, layout, space, textStyle, ux } from '../theme';

const ASIDE_COLUMNS = 4;
const asideWidth = ASIDE_COLUMNS * layout.grid.column + (ASIDE_COLUMNS - 1) * layout.grid.gutter;
const ROW_GAP = 12;
const SCROLL_OFFSET = SETTING_ROW_HEIGHT * 2;
const RING_ROOM = focus.border.outset + focus.border.width;

interface SettingsViewProps {
  serverName?: string;
  onBack: () => void;
  onSignOut?: () => void;
  update?: UpdateContextValue | null;
  streaming?: boolean;
}

const labelled = (label: string, value: string): string => `${label} : ${value}`;
const stateLabel = (label: string, on: boolean): string => labelled(label, on ? copy.settings.on : copy.settings.off);

const toggle = (key: 'autoSkip' | 'autoNext' | 'autoUpdate', prefs: Preferences) => () =>
  void setPreference(key, !prefs[key]);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

interface ToggleRowProps {
  label: string;
  help: string;
  on: boolean;
  onSelect: () => void;
  testID: string;
}

const ToggleRow = ({ label, help, on, onSelect, testID }: ToggleRowProps) => (
  <SettingRow
    label={label}
    detail={help}
    on={on}
    accessibilityLabel={stateLabel(label, on)}
    onSelect={onSelect}
    testID={testID}
  />
);

function UpdateRow({ update }: { update: UpdateContextValue }) {
  const { label, detail } = copy.settings.update.status[update.status](update.latest ?? '', update.installable);
  return (
    <SettingRow
      label={label}
      detail={detail}
      accessibilityLabel={`${label}, ${detail}`}
      onSelect={update.select}
      testID="settings-update"
    />
  );
}

function SignOutRow({ onSignOut }: { onSignOut: () => void }) {
  const [asked, setAsked] = useState(false);
  const { label, help, confirm } = copy.settings.signOut;
  return (
    <SettingRow
      label={asked ? confirm : label}
      detail={help}
      onSelect={asked ? onSignOut : () => setAsked(true)}
      testID="settings-sign-out"
    />
  );
}

export function SettingsView({ onBack, onSignOut, serverName, update = null, streaming = true }: SettingsViewProps) {
  const motion = useMotionPreference();
  const contrast = useContrastPreference();
  const prefs = usePreferences();
  const text = copy.settings;
  return (
    <SpatialNavigationRoot>
      <View style={styles.screen} testID="settings-screen">
        <View style={styles.aside}>
          <View style={styles.heading}>
            <Logo />
            <Text style={styles.title} accessibilityRole="header">
              {text.title}
            </Text>
            {!!serverName && (
              <Text style={styles.muted} numberOfLines={2} testID="settings-server">
                {text.server(serverName)}
              </Text>
            )}
          </View>
          <Text style={styles.version} testID="settings-version">
            {text.version(APP_VERSION, defaultDevice().device)}
          </Text>
        </View>
        <SpatialNavigationScrollView offsetFromStart={ux(SCROLL_OFFSET)} style={styles.scroll}>
          <SpatialNavigationView direction="vertical" style={styles.list}>
            <Section title={text.sections.playback}>
              <DefaultFocus>
                <ToggleRow
                  label={text.autoSkip.label}
                  help={text.autoSkip.help}
                  on={prefs.autoSkip}
                  onSelect={toggle('autoSkip', prefs)}
                  testID="settings-auto-skip"
                />
              </DefaultFocus>
              <ToggleRow
                label={text.autoNext.label}
                help={text.autoNext.help}
                on={prefs.autoNext}
                onSelect={toggle('autoNext', prefs)}
                testID="settings-auto-next"
              />
              {streaming && (
                <SettingRow
                  label={text.quality.label}
                  detail={text.quality.help}
                  value={text.quality.choice[prefs.quality]}
                  accessibilityLabel={labelled(text.quality.label, text.quality.choice[prefs.quality])}
                  onSelect={() => void setPreference('quality', nextChoice(QUALITY_CHOICES, prefs.quality))}
                  testID="settings-quality"
                />
              )}
              <SettingRow
                label={text.seekStep.label}
                detail={text.seekStep.help}
                value={text.seekStep.choice(prefs.seekStepS)}
                accessibilityLabel={labelled(text.seekStep.label, text.seekStep.choice(prefs.seekStepS))}
                onSelect={() => void setPreference('seekStepS', nextChoice(SEEK_CHOICES, prefs.seekStepS))}
                testID="settings-seek"
              />
            </Section>
            <Section title={text.sections.display}>
              <ToggleRow
                label={text.motion.label}
                help={text.motion.help}
                on={motion.reduced}
                onSelect={() => motion.setSetting(!motion.setting)}
                testID="settings-motion"
              />
              <ToggleRow
                label={text.contrast.label}
                help={text.contrast.help}
                on={contrast.enhanced}
                onSelect={() => contrast.setSetting(!contrast.setting)}
                testID="settings-contrast"
              />
            </Section>
            {update !== null && (
              <Section title={text.sections.update}>
                {update.installable && (
                  <ToggleRow
                    label={text.autoUpdate.label}
                    help={text.autoUpdate.help}
                    on={prefs.autoUpdate}
                    onSelect={toggle('autoUpdate', prefs)}
                    testID="settings-auto-update"
                  />
                )}
                <UpdateRow update={update} />
              </Section>
            )}
            <Section title={text.sections.account}>
              {onSignOut && <SignOutRow onSignOut={onSignOut} />}
              <SettingRow label={text.back} onSelect={onBack} testID="settings-back" />
            </Section>
          </SpatialNavigationView>
        </SpatialNavigationScrollView>
      </View>
    </SpatialNavigationRoot>
  );
}

export default function SettingsScreen() {
  const navigation = useNavigation();
  const onBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);
  const { session, signOut } = usePlex();
  const update = useUpdate();
  return (
    <SettingsView
      onBack={onBack}
      onSignOut={() => void signOut()}
      serverName={session?.server.name}
      update={update}
      streaming={Platform.OS !== 'web'}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.bg,
    paddingHorizontal: ux(layout.content.x),
    gap: ux(space.xxl),
  },
  aside: {
    width: ux(asideWidth),
    paddingVertical: ux(layout.content.y + space.md),
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heading: {
    gap: ux(space.sm),
  },
  title: {
    ...textStyle('display'),
    marginTop: ux(space.xl),
    color: colors.text,
  },
  muted: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  version: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
  scroll: {
    flex: 1,
  },
  list: {
    paddingVertical: ux(layout.content.y + space.md),
    paddingHorizontal: ux(RING_ROOM),
    gap: ux(space.xl),
  },
  section: {
    gap: ux(ROW_GAP),
  },
  sectionTitle: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
});

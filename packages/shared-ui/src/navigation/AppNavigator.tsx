import React, { useEffect } from 'react';
import { DarkTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { AccessibilityProvider } from '../accessibility/AccessibilityProvider';
import { GoBackConfiguration } from '../app/remote-control/GoBackConfiguration';
import Apercu, { currentApercu } from '../dev/Apercu';
import DataToggle from '../dev/DataToggle';
import { PlexProvider } from '../plex/PlexProvider';
import { colors } from '../theme';
import { UpdateProvider } from '../update/UpdateProvider';
import RootNavigator from './RootNavigator';

export interface AppNavigatorProps {
  fontsLoaded?: boolean;
  onReady?: () => void;
}

export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

export default function AppNavigator({ fontsLoaded = true, onReady }: AppNavigatorProps) {
  useEffect(() => {
    if (fontsLoaded && onReady) {
      onReady();
    }
  }, [fontsLoaded, onReady]);

  if (!fontsLoaded) {
    return null;
  }
  const preview = currentApercu();

  return (
    <AccessibilityProvider>
      <PlexProvider>
        {preview ? (
          <Apercu name={preview} />
        ) : (
          <UpdateProvider>
            <NavigationContainer theme={navigationTheme}>
              <GoBackConfiguration />
              <RootNavigator />
              <DataToggle />
            </NavigationContainer>
          </UpdateProvider>
        )}
      </PlexProvider>
    </AccessibilityProvider>
  );
}

import React from 'react';
import {NavigationContainer} from '@amazon-devices/react-navigation__native';
import {
  AccessibilityProvider,
  GoBackConfiguration,
  navigationTheme,
  PlexProvider,
  UpdateProvider,
} from '@lucarne/shared-ui';
import VegaRootNavigator from './VegaRootNavigator';

export default function VegaAppNavigator() {
  return (
    <AccessibilityProvider>
      <PlexProvider>
        <UpdateProvider>
          <NavigationContainer theme={navigationTheme}>
            <GoBackConfiguration />
            <VegaRootNavigator />
          </NavigationContainer>
        </UpdateProvider>
      </PlexProvider>
    </AccessibilityProvider>
  );
}

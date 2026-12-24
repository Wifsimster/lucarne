import React from 'react';
import {NavigationContainer} from '@amazon-devices/react-navigation__native';
import {
  AccessibilityProvider,
  GoBackConfiguration,
  navigationTheme,
  PlexProvider,
} from '@lucarne/shared-ui';
import VegaRootNavigator from './VegaRootNavigator';

export default function VegaAppNavigator() {
  return (
    <AccessibilityProvider>
      <PlexProvider>
        <NavigationContainer theme={navigationTheme}>
          <GoBackConfiguration />
          <VegaRootNavigator />
        </NavigationContainer>
      </PlexProvider>
    </AccessibilityProvider>
  );
}

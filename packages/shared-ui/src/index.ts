export { default as AppNavigator, navigationTheme } from './navigation/AppNavigator';
export type { AppNavigatorProps } from './navigation/AppNavigator';
export { default as RootNavigator } from './navigation/RootNavigator';
export { screenTransitions, useScreenTransitions } from './navigation/transitions';
export * from './navigation/types';

export * from './theme';

export { default as FocusablePressable } from './components/FocusablePressable';
export { default as LoadingIndicator } from './components/LoadingIndicator';
export { default as Logo } from './components/Logo';

export { default as ConnexionScreen } from './screens/ConnexionScreen';
export { default as DetailScreen } from './screens/DetailScreen';
export { default as HelloScreen } from './screens/HelloScreen';
export { default as HomeScreen } from './screens/HomeScreen';
export { default as PlayerScreen } from './screens/PlayerScreen';

export {
  AccessibilityProvider,
  useContrastPreference,
  useMotionPreference,
} from './accessibility/AccessibilityProvider';
export type { SystemAccessibility } from './accessibility/AccessibilityProvider';
export { default as SettingsScreen } from './screens/SettingsScreen';

export { configureRemoteControl } from './app/configureRemoteControl';
export { GoBackConfiguration } from './app/remote-control/GoBackConfiguration';

export { PlexProvider, usePlex } from './plex/PlexProvider';
export type { PlexContextValue, PlexStatus } from './plex/PlexProvider';
export { languageBadges } from './plex/languageBadges';
export type { LanguageBadge, PlexStream } from './plex/languageBadges';

export { UpdateProvider } from './update/UpdateProvider';

export { scaledPixels } from './hooks/useScale';

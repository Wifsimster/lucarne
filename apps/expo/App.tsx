import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppNavigator, configureRemoteControl, fontSources } from '@lucarne/shared-ui';

configureRemoteControl();

// Garde l'écran de démarrage jusqu'au chargement des polices Inter.
SplashScreen.preventAutoHideAsync();

export default function App() {
  const [loaded, error] = useFonts(fontSources);

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
      if (error) {
        console.warn(`Polices non chargées : ${error}`);
      }
    }
  }, [loaded, error]);

  return <AppNavigator fontsLoaded={loaded || !!error} />;
}

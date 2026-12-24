import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { usePlex } from '../plex/PlexProvider';
import { useScreenTransitions } from './transitions';
import ConnexionScreen from '../screens/ConnexionScreen';
import DetailScreen from '../screens/DetailScreen';
import HelloScreen from '../screens/HelloScreen';
import HomeScreen from '../screens/HomeScreen';
import PlayerScreen from '../screens/PlayerScreen';
import SettingsScreen from '../screens/SettingsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  const { status } = usePlex();
  const transitions = useScreenTransitions();
  if (status === 'loading') return null;
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {status === 'in' ? (
        <>
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Detail" component={DetailScreen} options={transitions.Detail} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={transitions.Settings} />
          <Stack.Screen name="Player" component={PlayerScreen} options={transitions.Player} />
        </>
      ) : (
        <>
          <Stack.Screen name="Hello" component={HelloScreen} />
          <Stack.Screen name="Connexion" component={ConnexionScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

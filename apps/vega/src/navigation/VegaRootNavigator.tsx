import React from 'react';
import {createNativeStackNavigator} from '@amazon-devices/react-navigation__native-stack';
import {
  ConnexionScreen,
  DetailScreen,
  HelloScreen,
  HomeScreen,
  PlayerScreen,
  RootStackParamList,
  SettingsScreen,
  usePlex,
  useScreenTransitions,
} from '@lucarne/shared-ui';
import {BenchScreen} from '../bench';

const Stack = createNativeStackNavigator<
  RootStackParamList & {Bench: undefined}
>();

export default function VegaRootNavigator() {
  const {status} = usePlex();
  const transitions = useScreenTransitions();
  if (status === 'loading') {
    return null;
  }
  return (
    <Stack.Navigator
      initialRouteName={BenchScreen ? 'Bench' : undefined}
      screenOptions={{headerShown: false}}>
      {BenchScreen ? (
        <Stack.Screen name="Bench" component={BenchScreen} />
      ) : null}
      {status === 'in' ? (
        <>
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen
            name="Detail"
            component={DetailScreen}
            options={transitions.Detail}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={transitions.Settings}
          />
          <Stack.Screen
            name="Player"
            component={PlayerScreen}
            options={transitions.Player}
          />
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

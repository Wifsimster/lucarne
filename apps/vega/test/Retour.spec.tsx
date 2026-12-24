import 'react-native';
import * as React from 'react';
import {Text} from 'react-native';
import {act, render, renderHook, screen} from '@testing-library/react-native';
import {BackHandler} from 'react-native';
import {NavigationContainer} from '@amazon-devices/react-navigation__native';
import {createNativeStackNavigator} from '@amazon-devices/react-navigation__native-stack';
import {GoBackConfiguration, HomeScreen} from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import {useBackAction} from '@lucarne/shared-ui/src/hooks/useBackAction';

let selectTab: ((tab: string) => void) | undefined;

jest.mock('@lucarne/shared-ui/src/components/TopBar', () => {
  const {Text} = require('react-native');
  return {
    __esModule: true,
    default: ({tab, onTab}: {tab: string; onTab: (t: string) => void}) => {
      (globalThis as {__onTab?: (t: string) => void}).__onTab = onTab;
      return <Text>{`onglet:${tab}`}</Text>;
    },
  };
});
jest.mock('@lucarne/shared-ui/src/screens/HomeContent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@lucarne/shared-ui/src/screens/LibraryContent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@lucarne/shared-ui/src/plex/PlexProvider', () => ({
  usePlex: () => ({session: null, signOut: jest.fn()}),
}));

type Handler = () => boolean | null | undefined;

let subscriptions: Handler[] = [];

const registered = (): Handler[] => subscriptions;

const keyDownThenRelease = (): boolean => {
  act(() => RemoteControlManager.emitKeyDown(SupportedKeys.Back));
  return pressBack();
};

const pressBack = (): boolean => {
  let handled = false;
  act(() => {
    const handlers = registered();
    for (let i = handlers.length - 1; i >= 0; i--) {
      if (handlers[i]()) {
        handled = true;
        break;
      }
    }
  });
  return handled;
};

beforeEach(() => {
  subscriptions = [];
  selectTab = (tab) =>
    act(() => (globalThis as {__onTab?: (t: string) => void}).__onTab?.(tab));
  (BackHandler.addEventListener as jest.Mock).mockClear();
  (BackHandler.addEventListener as jest.Mock).mockImplementation(
    (_event: string, handler: Handler) => {
      subscriptions.push(handler);
      return {
        remove: jest.fn(() => {
          subscriptions = subscriptions.filter((h) => h !== handler);
        }),
      };
    },
  );
});

describe('touche Retour livrée par BackHandler', () => {
  it('useBackAction s’abonne à hardwareBackPress et relaie le résultat', () => {
    const handler = jest.fn(() => true);
    renderHook(() => useBackAction(handler));
    expect(BackHandler.addEventListener).toHaveBeenCalledWith(
      'hardwareBackPress',
      expect.any(Function),
    );
    expect(pressBack()).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('useBackAction ne s’abonne pas quand il est désactivé', () => {
    renderHook(() => useBackAction(() => true, false));
    expect(BackHandler.addEventListener).not.toHaveBeenCalled();
    expect(pressBack()).toBe(false);
  });

  it('useBackAction se désabonne au démontage', () => {
    const {unmount} = renderHook(() => useBackAction(() => true));
    expect(registered()).toHaveLength(1);
    unmount();
    expect(registered()).toHaveLength(0);
    expect(pressBack()).toBe(false);
  });

  it('Retour depuis la fiche : touche pressée puis relâchée revient à la racine sans quitter', async () => {
    const Stack = createNativeStackNavigator();
    let nav: {navigate: (name: string) => void} | undefined;
    const Racine = ({navigation}: {navigation: typeof nav}) => {
      nav = navigation;
      return <Text>racine</Text>;
    };
    const Fiche = () => <Text>fiche</Text>;
    render(
      <NavigationContainer>
        <GoBackConfiguration />
        <Stack.Navigator screenOptions={{headerShown: false}}>
          <Stack.Screen name="Racine" component={Racine as never} />
          <Stack.Screen name="Fiche" component={Fiche} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(await screen.findByText('racine')).toBeTruthy();
    expect(pressBack()).toBe(false);

    act(() => nav?.navigate('Fiche'));
    expect(await screen.findByText('fiche')).toBeTruthy();
    expect(keyDownThenRelease()).toBe(true);
    expect(await screen.findByText('racine')).toBeTruthy();
    expect(pressBack()).toBe(false);
  });

  it.each([
    ['movies', 'Films'],
    ['shows', 'Séries'],
  ])('Retour depuis %s (%s) revient à Accueil sans quitter', async (tabKey) => {
    const Stack = createNativeStackNavigator();
    render(
      <NavigationContainer>
        <GoBackConfiguration />
        <Stack.Navigator screenOptions={{headerShown: false}}>
          <Stack.Screen name="Home" component={HomeScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(await screen.findByText('onglet:home')).toBeTruthy();
    expect(pressBack()).toBe(false);

    selectTab?.(tabKey);
    expect(await screen.findByText(`onglet:${tabKey}`)).toBeTruthy();
    expect(keyDownThenRelease()).toBe(true);
    expect(await screen.findByText('onglet:home')).toBeTruthy();
    expect(pressBack()).toBe(false);
  });
});

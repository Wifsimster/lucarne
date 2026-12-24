import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { AccessibilityProvider, colors, configureRemoteControl, type SystemAccessibility } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { MainView } from '@lucarne/shared-ui/src/screens/HomeScreen';
import { SettingsView } from '@lucarne/shared-ui/src/screens/SettingsScreen';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

jest.mock('react-native-keyevent', () => ({
  __esModule: true,
  default: { onKeyDownListener: jest.fn(), removeKeyDownListener: jest.fn() },
}));

configureRemoteControl();

const system: SystemAccessibility = { reduceMotion: async () => false, highContrast: async () => false };
const press = (key: SupportedKeys) => act(() => RemoteControlManager.emitKeyDown(key));

const tabs = [copy.tabs.home, copy.tabs.movies, copy.tabs.shows, copy.tabs.search];

function backgroundOf(label: string) {
  const node = screen.getByLabelText(label);
  let child = node.children[0] as typeof node | string | undefined;
  while (child && typeof child !== 'string' && !StyleSheet.flatten(child.props.style)?.backgroundColor) {
    child = child.children[0] as typeof node | string | undefined;
  }
  if (!child || typeof child === 'string') return undefined;
  return StyleSheet.flatten(child.props.style).backgroundColor;
}

const expectFocused = (label: string) => expect(backgroundOf(label)).toBe(colors.focusFill);
const expectNotFocused = (label: string) => expect(backgroundOf(label)).not.toBe(colors.focusFill);

const onSignOut = jest.fn();
const onSettings = jest.fn();

beforeEach(async () => {
  onSignOut.mockClear();
  onSettings.mockClear();
  render(
    <AccessibilityProvider system={system}>
      <MainView tab="home" onTab={jest.fn()} onSignOut={onSignOut} onSettings={onSettings} focusSelectedTab>
        <Text>contenu</Text>
      </MainView>
    </AccessibilityProvider>,
  );
  await act(async () => {});
});

describe('barre du haut', () => {
  it('ne montre aucun nom de serveur', () => {
    expect(screen.queryByText(/Serveur/)).toBeNull();
  });

  it('nomme les boutons pour le lecteur d’écran, sans texte visible pour Réglages et Se déconnecter', () => {
    expect(screen.getByRole('button', { name: copy.home.settings })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.home.signOut })).toBeTruthy();
    expect(screen.queryByText(copy.home.settings)).toBeNull();
    expect(screen.queryByText(copy.home.signOut)).toBeNull();
    tabs.forEach((name) => expect(screen.getByRole('button', { name })).toBeTruthy());
  });

  it('garde l’ordre du focus : onglets, Réglages, Se déconnecter', () => {
    expectFocused(copy.tabs.home);
    [copy.tabs.movies, copy.tabs.shows, copy.tabs.search, copy.home.settings, copy.home.signOut].forEach((label) => {
      press(SupportedKeys.Right);
      expectFocused(label);
    });
    press(SupportedKeys.Right);
    expectFocused(copy.home.signOut);
    press(SupportedKeys.Left);
    expectFocused(copy.home.settings);
    expectNotFocused(copy.home.signOut);
  });

  it('OK sur l’icône Réglages ouvre les réglages, sur l’icône de sortie déconnecte', () => {
    [copy.tabs.movies, copy.tabs.shows, copy.tabs.search, copy.home.settings].forEach(() => press(SupportedKeys.Right));
    press(SupportedKeys.Enter);
    expect(onSettings).toHaveBeenCalledTimes(1);
    press(SupportedKeys.Right);
    press(SupportedKeys.Enter);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('Réglages et serveur', () => {
  it('montre le serveur en lecture seule', async () => {
    screen.unmount();
    render(
      <AccessibilityProvider system={system}>
        <SettingsView onBack={jest.fn()} serverName="NAS" />
      </AccessibilityProvider>,
    );
    await act(async () => {});
    expect(screen.getByText('Serveur : NAS')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });
});

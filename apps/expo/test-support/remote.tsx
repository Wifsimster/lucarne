import { act, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colors, configureRemoteControl } from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import { OK_HOLD_MS } from '@lucarne/shared-ui/src/utils/okHold';

export { SupportedKeys };

configureRemoteControl();

export const press = (key: SupportedKeys) => act(() => RemoteControlManager.emitKeyDown(key));

export const pressSettled = (key: SupportedKeys) =>
  act(async () => {
    RemoteControlManager.emitKeyDown(key);
  });

export const tapOk = () =>
  act(async () => {
    RemoteControlManager.emitKeyDown(SupportedKeys.Enter);
    RemoteControlManager.emitKeyUp(SupportedKeys.Enter);
  });

export const holdOk = async () => {
  await act(async () => {
    RemoteControlManager.emitKeyDown(SupportedKeys.Enter);
    await new Promise((resolve) => setTimeout(resolve, OK_HOLD_MS + 50));
  });
  await act(async () => {
    RemoteControlManager.emitKeyDown(SupportedKeys.Enter);
    RemoteControlManager.emitKeyUp(SupportedKeys.Enter);
  });
};

export const pressAll = (keys: readonly SupportedKeys[]) => {
  for (const key of keys) press(key);
};

export const times = (key: SupportedKeys, count: number): SupportedKeys[] => Array.from({ length: count }, () => key);

export function buttonOf(label: string) {
  let node = screen.getByText(label).parent;
  while (node && !StyleSheet.flatten(node.props.style)?.backgroundColor) node = node.parent;
  if (!node) throw new Error(`pas de fond pour « ${label} »`);
  return node;
}

export const isFocused = (label: string): boolean =>
  StyleSheet.flatten(buttonOf(label).props.style).backgroundColor === colors.focusFill;

export const expectFocused = (label: string) => {
  expect(screen.getByText(label)).toHaveStyle({ color: colors.onFocusFill });
  expect(StyleSheet.flatten(buttonOf(label).props.style).backgroundColor).toBe(colors.focusFill);
};

export const expectNotFocused = (label: string) => {
  expect(isFocused(label)).toBe(false);
};

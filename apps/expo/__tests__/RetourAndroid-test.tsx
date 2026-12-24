import { renderHook } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { useBackAction } from '@lucarne/shared-ui/src/hooks/useBackAction.android';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import { SupportedKeys } from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';

type Listener = () => boolean | null | undefined;
const listeners: Listener[] = [];

const pressBack = (): boolean => {
  for (let index = listeners.length - 1; index >= 0; index -= 1) {
    if (listeners[index]()) return true;
  }
  return false;
};

beforeEach(() => {
  listeners.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener);
    return {
      remove: () => {
        const at = listeners.indexOf(listener);
        if (at >= 0) listeners.splice(at, 1);
      },
    };
  });
});
afterEach(() => jest.restoreAllMocks());

describe('Retour sur Android TV : la touche arrive par BackHandler', () => {
  it('le dernier gestionnaire monté répond d’abord, et un retour true arrête la chaîne', () => {
    const screen = jest.fn(() => true);
    const sheet = jest.fn(() => true);
    renderHook(() => useBackAction(screen));
    const top = renderHook(() => useBackAction(sheet));
    pressBack();
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(screen).not.toHaveBeenCalled();
    top.unmount();
    pressBack();
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(screen).toHaveBeenCalledTimes(1);
  });

  it('un gestionnaire qui rend false laisse la main au précédent', () => {
    const screen = jest.fn(() => true);
    const prompt = jest.fn(() => false);
    renderHook(() => useBackAction(screen));
    renderHook(() => useBackAction(prompt));
    pressBack();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen).toHaveBeenCalledTimes(1);
  });

  it('désactivé, il ne répond pas', () => {
    const handler = jest.fn(() => true);
    renderHook(() => useBackAction(handler, false));
    pressBack();
    expect(handler).not.toHaveBeenCalled();
  });

  it('ne dépend plus de la touche du RemoteControlManager, que la télécommande n’envoie pas', () => {
    const handler = jest.fn(() => true);
    renderHook(() => useBackAction(handler));
    RemoteControlManager.emitKeyDown(SupportedKeys.Back);
    expect(handler).not.toHaveBeenCalled();
  });
});

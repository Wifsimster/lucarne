import { IComponentInstance, useKeplerAppStateManager } from '@amazon-devices/react-native-kepler';

export interface KeplerApp {
  componentInstance: () => IComponentInstance;
  onBackground: (callback: (state: string) => void) => { remove: () => void };
}

export function useKeplerApp(): KeplerApp {
  const manager = useKeplerAppStateManager();
  return {
    componentInstance: () => manager.getComponentInstance(),
    onBackground: (callback) =>
      manager.addEventListener('change', (state) => {
        if (state === 'background' || state === 'inactive') callback(state);
      }),
  };
}

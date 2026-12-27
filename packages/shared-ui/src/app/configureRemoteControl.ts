import { Directions, SpatialNavigation } from 'react-tv-space-navigation';
import { SupportedKeys } from './remote-control/SupportedKeys';
import RemoteControlManager from './remote-control/RemoteControlManager';
import { pressOk } from '../utils/okHold';

const mapping: { [key in SupportedKeys]?: Directions | null } = {
  [SupportedKeys.Right]: Directions.RIGHT,
  [SupportedKeys.Left]: Directions.LEFT,
  [SupportedKeys.Up]: Directions.UP,
  [SupportedKeys.Down]: Directions.DOWN,
  [SupportedKeys.Enter]: Directions.ENTER,
  [SupportedKeys.Back]: null,
};

let configured = false;

/**
 * Branche la télécommande (RemoteControlManager.<plateforme>) sur react-tv-space-navigation.
 * À appeler une fois, au démarrage de chaque appli, avant le premier rendu.
 */
export function configureRemoteControl(): void {
  if (configured) return;
  configured = true;
  SpatialNavigation.configureRemoteControl({
    remoteControlSubscriber: (callback) =>
      RemoteControlManager.addNavigationListener((keyEvent: SupportedKeys) => {
        const direction = mapping[keyEvent];
        if (direction === undefined) return;
        if (keyEvent === SupportedKeys.Enter) pressOk(() => callback(direction));
        else callback(direction);
      }),
    remoteControlUnsubscriber: (remoteControlListener) => {
      RemoteControlManager.removeNavigationListener(remoteControlListener);
    },
  });
}

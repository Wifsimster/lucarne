import mitt from 'mitt';
import type { HWEvent } from 'react-native';
import { SupportedKeys } from './SupportedKeys';
import { noteKey } from '../../utils/navLog';
import { RemoteControlManagerInterface } from './RemoteControlManager.interface';

// Map Vega/Kepler HWEvent eventType to SupportedKeys.
// RN 0.83 reports normalized names on newer Vega OS and raw key names on older ones, so map both.
const EVENT_TYPE_MAPPING: Record<string, SupportedKeys> = {
  left: SupportedKeys.Left,
  right: SupportedKeys.Right,
  down: SupportedKeys.Down,
  up: SupportedKeys.Up,
  select: SupportedKeys.Enter,
  enter: SupportedKeys.Enter,
  back: SupportedKeys.Back,
  playpause: SupportedKeys.PlayPause,
  skip_backward: SupportedKeys.Rewind,
  rewind: SupportedKeys.Rewind,
  skip_forward: SupportedKeys.FastForward,
  fastforward: SupportedKeys.FastForward,
  forward: SupportedKeys.FastForward,
};

const HOLD_REPEAT_MS = 500;

// TVEventHandler de Vega, tel que ce fichier l'utilise (le premier argument n'est qu'un contexte).
interface KeplerTVEventHandler {
  enable(component: unknown, callback: (component: unknown, event: HWEvent) => void): void;
  disable(): void;
}

class RemoteControlManager implements RemoteControlManagerInterface {
  private eventEmitter = mitt<{ keyDown: SupportedKeys; keyUp: SupportedKeys; navKey: SupportedKeys }>();
  private tvEventHandler: KeplerTVEventHandler;
  private held = new Map<SupportedKeys, { since: number; last: number }>();

  constructor() {
    // Initialize TVEventHandler for Vega/Kepler platform
    // Import dynamically to avoid issues with types
    const { TVEventHandler } = require('react-native');
    this.tvEventHandler = new TVEventHandler();
    this.tvEventHandler.enable(this, this.handleHWEvent);
  }

  private handleHWEvent = (_component: unknown, event: HWEvent): void => {
    const mappedKey = EVENT_TYPE_MAPPING[event.eventType];
    if (!mappedKey) return;
    if (event.eventKeyAction === 1) {
      this.held.delete(mappedKey);
      this.eventEmitter.emit('keyUp', mappedKey);
    } else if (event.eventKeyAction === 0 || event.eventKeyAction === undefined) {
      this.handleDown(mappedKey, event.eventKeyAction === 0);
    }
  };

  private handleDown(key: SupportedKeys, tracked: boolean): void {
    const now = Date.now();
    const previous = tracked ? this.held.get(key) : undefined;
    const repeat = previous !== undefined && now - previous.last < HOLD_REPEAT_MS;
    const since = repeat ? previous.since : now;
    if (tracked) this.held.set(key, { since, last: now });
    const navigable = !repeat || now - since >= HOLD_REPEAT_MS;
    noteKey(key, 'remote', tracked ? (repeat ? (navigable ? 'repeat' : 'ignored-repeat') : 'down') : 'none', !repeat);
    this.eventEmitter.emit('keyDown', key);
    if (navigable) this.eventEmitter.emit('navKey', key);
  }

  addKeydownListener = (listener: (event: SupportedKeys) => void): ((event: SupportedKeys) => void) => {
    this.eventEmitter.on('keyDown', listener);
    return listener;
  };

  removeKeydownListener = (listener: (event: SupportedKeys) => void): void => {
    this.eventEmitter.off('keyDown', listener);
  };

  emitKeyDown = (key: SupportedKeys): void => {
    this.eventEmitter.emit('keyDown', key);
    this.eventEmitter.emit('navKey', key);
  };

  addNavigationListener = (listener: (event: SupportedKeys) => void): ((event: SupportedKeys) => void) => {
    this.eventEmitter.on('navKey', listener);
    return listener;
  };

  removeNavigationListener = (listener: (event: SupportedKeys) => void): void => {
    this.eventEmitter.off('navKey', listener);
  };

  addKeyupListener = (listener: (event: SupportedKeys) => void): ((event: SupportedKeys) => void) => {
    this.eventEmitter.on('keyUp', listener);
    return listener;
  };

  removeKeyupListener = (listener: (event: SupportedKeys) => void): void => {
    this.eventEmitter.off('keyUp', listener);
  };

  emitKeyUp = (key: SupportedKeys): void => {
    this.eventEmitter.emit('keyUp', key);
  };

  cleanup = (): void => {
    this.tvEventHandler.disable();
  };
}

export default new RemoteControlManager();

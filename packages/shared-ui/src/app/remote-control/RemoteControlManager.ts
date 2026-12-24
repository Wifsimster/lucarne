import mitt from 'mitt';
import { Platform } from 'react-native';
import { SupportedKeys } from './SupportedKeys';
import { noteKey } from '../../utils/navLog';
import { RemoteControlManagerInterface } from './RemoteControlManager.interface';

const KEY_MAPPING: Record<string, SupportedKeys> = {
  ArrowRight: SupportedKeys.Right,
  ArrowLeft: SupportedKeys.Left,
  ArrowUp: SupportedKeys.Up,
  ArrowDown: SupportedKeys.Down,
  Enter: SupportedKeys.Enter,
  Backspace: SupportedKeys.Back,
  Escape: SupportedKeys.Back, // Retour au clavier, comme dans tout navigateur
  GoBack: SupportedKeys.Back, // For LG WebOS Magic Remote
};

class RemoteControlManager implements RemoteControlManagerInterface {
  private eventEmitter = mitt<{ keyDown: SupportedKeys; keyUp: SupportedKeys }>();

  constructor() {
    if (Platform.OS === 'web') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
    }
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const mappedKey = KEY_MAPPING[event.code] || KEY_MAPPING[event.key];
    if (mappedKey) {
      // La télécommande est seule maître de ces touches : pas de clic natif d'un bouton qui aurait
      // gardé le focus du navigateur (Entrée), pas de défilement de la page (flèches).
      event.preventDefault();
      noteKey(mappedKey, 'keyboard', 'none', true);
      this.eventEmitter.emit('keyDown', mappedKey);
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    const mappedKey = KEY_MAPPING[event.code] || KEY_MAPPING[event.key];
    if (mappedKey) {
      this.eventEmitter.emit('keyUp', mappedKey);
    }
  };

  addKeydownListener = (listener: (event: SupportedKeys) => void): ((event: SupportedKeys) => void) => {
    this.eventEmitter.on('keyDown', listener);
    return listener;
  };

  removeKeydownListener = (listener: (event: SupportedKeys) => void): void => {
    this.eventEmitter.off('keyDown', listener);
  };

  emitKeyDown = (key: SupportedKeys): void => {
    this.eventEmitter.emit('keyDown', key);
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

  addNavigationListener = (listener: (event: SupportedKeys) => void): ((event: SupportedKeys) => void) =>
    this.addKeydownListener(listener);

  removeNavigationListener = (listener: (event: SupportedKeys) => void): void => this.removeKeydownListener(listener);
}

export default new RemoteControlManager();

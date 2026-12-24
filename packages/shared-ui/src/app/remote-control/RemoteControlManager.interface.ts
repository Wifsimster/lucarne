import { SupportedKeys } from './SupportedKeys';

// Define a type for the listener function
export type KeydownListener = (event: SupportedKeys) => void;

export interface RemoteControlManagerInterface {
  /** Renvoie le listener, à repasser tel quel à removeKeydownListener. */
  addKeydownListener(listener: KeydownListener): KeydownListener;
  removeKeydownListener(listener: KeydownListener): void;
  emitKeyDown(key: SupportedKeys): void;
  addKeyupListener(listener: KeydownListener): KeydownListener;
  removeKeyupListener(listener: KeydownListener): void;
  emitKeyUp(key: SupportedKeys): void;
  /** Touches destinées à la navigation spatiale : sur Vega, sans le premier repeat d'un appui un peu long. */
  addNavigationListener(listener: KeydownListener): KeydownListener;
  removeNavigationListener(listener: KeydownListener): void;
}

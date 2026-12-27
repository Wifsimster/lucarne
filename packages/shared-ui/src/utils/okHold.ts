import RemoteControlManager from '../app/remote-control/RemoteControlManager';
import { SupportedKeys } from '../app/remote-control/SupportedKeys';

export const OK_HOLD_MS = 500;
const REPEAT_SILENCE_MS = 700;

let pressing = false;
let swallowUntil = 0;

const release = (key: SupportedKeys): void => {
  if (key !== SupportedKeys.Enter) return;
  swallowUntil = 0;
  RemoteControlManager.removeKeyupListener(release);
};

const swallowRepeats = (): void => {
  if (swallowUntil === 0) RemoteControlManager.addKeyupListener(release);
  swallowUntil = Date.now() + REPEAT_SILENCE_MS;
};

export function pressOk(deliver: () => void): void {
  if (swallowUntil > 0) {
    if (Date.now() < swallowUntil) {
      swallowUntil = Date.now() + REPEAT_SILENCE_MS;
      return;
    }
    release(SupportedKeys.Enter);
  }
  pressing = true;
  try {
    deliver();
  } finally {
    pressing = false;
  }
}

export interface OkHold {
  press: (short: () => void, long: () => void) => void;
  cancel: () => void;
}

export function createOkHold(): OkHold {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let onUp: ((key: SupportedKeys) => void) | null = null;

  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    if (onUp !== null) RemoteControlManager.removeKeyupListener(onUp);
    timer = null;
    onUp = null;
  };

  return {
    press: (short, long) => {
      if (timer !== null) return;
      if (!pressing) {
        short();
        return;
      }
      onUp = (key) => {
        if (key !== SupportedKeys.Enter) return;
        cancel();
        short();
      };
      RemoteControlManager.addKeyupListener(onUp);
      timer = setTimeout(() => {
        cancel();
        swallowRepeats();
        long();
      }, OK_HOLD_MS);
    },
    cancel,
  };
}

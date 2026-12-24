import { useEffect, useRef } from 'react';
import RemoteControlManager from '../app/remote-control/RemoteControlManager';
import { SupportedKeys } from '../app/remote-control/SupportedKeys';

interface Entry {
  current: () => boolean;
}

const stack: Entry[] = [];

const onKey = (key: SupportedKeys) => {
  if (key !== SupportedKeys.Back) return;
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    if (stack[index].current()) return;
  }
};

export function useBackAction(handler: () => boolean, enabled = true): void {
  const entry = useRef<Entry>({ current: handler });
  entry.current.current = handler;

  useEffect(() => {
    if (!enabled) return undefined;
    const registered = entry.current;
    if (stack.length === 0) RemoteControlManager.addKeydownListener(onKey);
    stack.push(registered);
    return () => {
      stack.splice(stack.indexOf(registered), 1);
      if (stack.length === 0) RemoteControlManager.removeKeydownListener(onKey);
    };
  }, [enabled]);
}

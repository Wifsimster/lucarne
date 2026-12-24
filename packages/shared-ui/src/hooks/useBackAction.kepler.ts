import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

export function useBackAction(handler: () => boolean, enabled = true): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => handlerRef.current());
    return () => subscription.remove();
  }, [enabled]);
}

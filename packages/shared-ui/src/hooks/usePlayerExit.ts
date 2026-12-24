import { useCallback, useEffect, useRef } from 'react';
import { useBackAction } from './useBackAction';

export const EXIT_DELAY_MS = 300;

export function usePlayerExit(
  release: () => void,
  goBack: () => void,
  enabled = true,
  intercept?: () => boolean,
): () => void {
  const leaving = useRef(false);
  const releaseRef = useRef(release);
  const goBackRef = useRef(goBack);
  const interceptRef = useRef(intercept);
  releaseRef.current = release;
  interceptRef.current = intercept;
  goBackRef.current = goBack;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    releaseRef.current();
    timerRef.current = setTimeout(() => goBackRef.current(), EXIT_DELAY_MS);
  }, []);

  useBackAction(() => {
    if (interceptRef.current?.()) return true;
    leave();
    return true;
  }, enabled);

  return leave;
}

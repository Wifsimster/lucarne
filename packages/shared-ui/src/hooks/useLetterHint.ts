import { useCallback, useEffect, useRef, useState } from 'react';

import { motion } from '../theme';

export const LETTER_HIDE_MS = motion.letter.hideMs;

export interface LetterHint {
  letter: string | null;
  visible: boolean;
  show: (letter: string | null) => void;
}

export function useLetterHint(hideAfterMs: number = LETTER_HIDE_MS): LetterHint {
  const [state, setState] = useState<{ letter: string | null; visible: boolean }>({ letter: null, visible: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const show = useCallback(
    (letter: string | null) => {
      clear();
      if (letter === null) {
        setState((previous) => (previous.visible ? { ...previous, visible: false } : previous));
        return;
      }
      setState((previous) => (previous.visible && previous.letter === letter ? previous : { letter, visible: true }));
      timer.current = setTimeout(() => {
        timer.current = null;
        setState((previous) => ({ ...previous, visible: false }));
      }, hideAfterMs);
    },
    [clear, hideAfterMs],
  );

  useEffect(() => clear, [clear]);

  return { letter: state.letter, visible: state.visible, show };
}

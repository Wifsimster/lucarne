import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import { letterAt, type LetterStart } from '@lucarne/plex';

export interface GridHandle {
  focus: (row: number) => void;
  reveal: (row: number) => void;
  scrollTo: (row: number) => void;
  currentlyFocusedItemIndex: number;
}

interface LetterJumpOptions {
  letters: readonly LetterStart[];
  columns: number;
  cards: MutableRefObject<Map<number, SpatialNavigationNodeRef>>;
  scrollDuration: () => number;
  onJump?: (index: number) => void;
  onLetter: (letter: string) => void;
}

export interface LetterJump {
  grid: MutableRefObject<GridHandle | null>;
  letter: string | null;
  scrollDuration: () => number;
  move: (start: LetterStart) => void;
  follow: (start: LetterStart) => void;
  pick: (start: LetterStart) => void;
  leave: () => void;
  redirect: (index: number | null) => boolean;
}

export function useLetterJump({
  letters,
  columns,
  cards,
  scrollDuration,
  onJump,
  onLetter,
}: LetterJumpOptions): LetterJump {
  const grid = useRef<GridHandle | null>(null);
  const [letter, setLetter] = useState<string | null>(null);
  const [arrival, setArrival] = useState(0);
  const pending = useRef<number | null>(null);
  const wanted = useRef<number | null>(null);
  const instant = useRef(false);
  const landed = useRef(0);
  const lettersRef = useRef(letters);
  lettersRef.current = letters;

  useEffect(() => {
    if (letters.length === 0) landed.current = 0;
    setLetter(letterAt(letters, landed.current));
  }, [letters]);

  const reveal = useCallback(
    (index: number) => {
      instant.current = true;
      onJump?.(index);
      grid.current?.reveal(Math.floor(index / columns));
    },
    [onJump, columns],
  );

  const goTo = useCallback(
    (index: number) => {
      wanted.current = index;
      reveal(index);
      setArrival((value) => value + 1);
    },
    [reveal],
  );

  useEffect(() => {
    const index = wanted.current;
    if (index === null) return;
    wanted.current = null;
    pending.current = null;
    try {
      cards.current.get(index)?.focus();
    } catch {
      instant.current = false;
    }
  }, [arrival, cards]);

  const move = useCallback(
    (start: LetterStart) => {
      pending.current = start.index;
      onLetter(start.letter);
    },
    [onLetter],
  );

  const follow = useCallback(
    (start: LetterStart) => {
      setLetter(start.letter);
      reveal(start.index);
    },
    [reveal],
  );

  const pick = useCallback((start: LetterStart) => goTo(start.index), [goTo]);

  const leave = useCallback(() => {
    pending.current = null;
  }, []);

  const redirect = useCallback(
    (index: number | null) => {
      const target = pending.current;
      if (target !== null && target !== index) {
        goTo(target);
        return true;
      }
      pending.current = null;
      if (index !== null) {
        instant.current = false;
        landed.current = index;
        setLetter(letterAt(lettersRef.current, index));
      }
      return false;
    },
    [goTo],
  );

  const duration = useCallback(() => (instant.current ? 0 : scrollDuration()), [scrollDuration]);

  return { grid, letter, scrollDuration: duration, move, follow, pick, leave, redirect };
}

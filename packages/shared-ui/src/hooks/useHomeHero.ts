import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlexItem, PlexServerTarget } from '@lucarne/plex';
import {
  followsFocus,
  keepHero,
  sameHero,
  topRow,
  type HeroRow,
  type HeroRows,
  type HeroTarget,
} from '../plex/homeHero';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { backdropPath } from '../format';
import { usePlex } from '../plex/PlexProvider';
import { motion } from '../theme';
import { prefetchBackdrop } from '../utils/prefetch';

interface HomeHero {
  target: HeroTarget | null;
  raised: boolean;
  onFocusCard: (row: HeroRow, item: PlexItem) => void;
}

export function useHomeHero(rows: HeroRows): HomeHero {
  const [target, setTarget] = useState<HeroTarget | null>(() => keepHero(rows, null));
  const [raised, setRaised] = useState(false);
  const rowsRef = useRef(rows);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { api } = usePlex();
  const { reduced } = useMotionPreference();
  const prefetchTarget = useRef<PlexServerTarget | null | undefined>(api?.target);
  prefetchTarget.current = reduced ? null : api?.target;
  rowsRef.current = rows;

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (detailTimer.current !== null) clearTimeout(detailTimer.current);
    detailTimer.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const { resume, onDeck, recent } = rows;
  useEffect(() => {
    setTarget((current) => {
      const next = keepHero({ resume, onDeck, recent }, current);
      return sameHero(current, next) ? current : next;
    });
    if (topRow({ resume, onDeck, recent }) === null) setRaised(false);
  }, [resume, onDeck, recent]);

  const onFocusCard = useCallback(
    (row: HeroRow, item: PlexItem) => {
      const current = rowsRef.current;
      setRaised(row !== topRow(current));
      cancel();
      detailTimer.current = setTimeout(() => {
        detailTimer.current = null;
        prefetchBackdrop(prefetchTarget.current, backdropPath(item));
      }, motion.image.detailPrefetchMs);
      if (!followsFocus(current, row)) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        const list = row === 'resume' ? current.resume : row === 'onDeck' ? current.onDeck : [];
        const index = list.findIndex((candidate) => candidate.ratingKey === item.ratingKey);
        [list[index - 1], list[index + 1]].forEach((neighbor) => {
          if (index >= 0 && neighbor) prefetchBackdrop(prefetchTarget.current, backdropPath(neighbor));
        });
        setTarget((previous) =>
          previous !== null && previous.row === row && previous.item.ratingKey === item.ratingKey
            ? previous
            : { row, item },
        );
      }, motion.hero.delayMs);
    },
    [cancel],
  );

  return { target, raised, onFocusCard };
}

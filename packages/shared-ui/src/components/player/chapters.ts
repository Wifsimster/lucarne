import type { PlexChapter } from '@lucarne/plex';
import { copy } from '../../copy';

const GENERIC_TITLE_RE = /^(?:(?:chapter|chapitre)\s*\d+|\d+|\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)$/i;

export function chapterMarks(chapters: readonly PlexChapter[] | undefined, durationS: number): number[] {
  if (!chapters || chapters.length < 2 || durationS <= 0) return [];
  return chapters
    .map((chapter) => (chapter.startMs / (durationS * 1000)) * 100)
    .filter((percent) => percent > 0 && percent < 100);
}

export function chapterLabel(chapters: readonly PlexChapter[] | undefined, positionS: number): string | null {
  if (!chapters || chapters.length < 2) return null;
  let at = -1;
  chapters.forEach((chapter, index) => {
    if (chapter.startMs <= positionS * 1000) at = index;
  });
  if (at < 0) return null;
  const title = chapters[at].title?.trim() ?? '';
  return title === '' || GENERIC_TITLE_RE.test(title) ? copy.player.chapter(at + 1) : title;
}

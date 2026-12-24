export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

export const SUBTITLE_MAX_BYTES = 2_000_000;

const TIMING = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
const TAGS = /<[^>]*>|\{\\[^}]*\}/g;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&quot;': '"' };

const toMs = (h: string | undefined, m: string, s: string, ms: string): number =>
  (Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(ms.padEnd(3, '0'));

const clean = (lines: string[]): string =>
  lines
    .join('\n')
    .replace(TAGS, '')
    .replace(/&(?:amp|lt|gt|nbsp|quot);/g, (entity) => ENTITIES[entity] ?? entity)
    .trim();

export function parseCues(source: string): SubtitleCue[] {
  const lines = source.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  const cues: SubtitleCue[] = [];
  let index = 0;
  while (index < lines.length) {
    const match = TIMING.exec(lines[index] ?? '');
    index += 1;
    if (!match) continue;
    const startMs = toMs(match[1], match[2] ?? '0', match[3] ?? '0', match[4] ?? '0');
    const endMs = toMs(match[5], match[6] ?? '0', match[7] ?? '0', match[8] ?? '0');
    const body: string[] = [];
    while (index < lines.length && (lines[index] ?? '').trim() !== '') {
      body.push(lines[index] ?? '');
      index += 1;
    }
    const text = clean(body);
    if (text !== '' && endMs > startMs) cues.push({ startMs, endMs, text });
  }
  return cues.sort((a, b) => a.startMs - b.startMs);
}

export function shiftCues(cues: readonly SubtitleCue[], offsetMs: number): SubtitleCue[] {
  if (offsetMs === 0) return [...cues];
  return cues
    .map((cue) => ({ ...cue, startMs: Math.max(0, cue.startMs - offsetMs), endMs: cue.endMs - offsetMs }))
    .filter((cue) => cue.endMs > 0);
}

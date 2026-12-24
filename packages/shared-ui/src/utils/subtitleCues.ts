import { parseCues, SUBTITLE_MAX_BYTES, type SubtitleCue } from '@lucarne/plex';

export async function loadSubtitleCues(url: string, signal?: AbortSignal): Promise<SubtitleCue[]> {
  const response = await fetch(url, signal ? { signal } : undefined);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.text();
  if (body.length > SUBTITLE_MAX_BYTES) throw new Error('sous-titres trop volumineux');
  return parseCues(body);
}

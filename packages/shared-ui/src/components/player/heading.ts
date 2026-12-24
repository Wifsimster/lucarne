import type { PlexItem, PlexMedia, QualityStep } from '@lucarne/plex';
import { copy } from '../../copy';
import { episodeLabel, qualityLabel } from '../../format';

export interface PlayerHeadingText {
  title: string;
  subtitle: string | null;
}

export function playerHeading(item: PlexItem): PlayerHeadingText {
  if (item.type !== 'episode') return { title: item.title, subtitle: null };
  const label = episodeLabel(item);
  const series = item.grandparentTitle;
  if (!series) return { title: item.title, subtitle: label };
  return { title: series, subtitle: label ? `${label} · ${item.title}` : item.title };
}

export function remainingClock(clock: string): string {
  return `−${clock}`;
}

export function playedQuality(media: Pick<PlexMedia, 'videoResolution'>, step: QualityStep | undefined): string | null {
  const source = qualityLabel(media.videoResolution);
  if (!step) return source;
  const height = step.size.split('x')[1];
  const played = qualityLabel(height);
  if (!played) return source;
  if (source === 'SD') return source;
  const sourceHeight = source === '4K' ? 2160 : Number.parseInt(source ?? '', 10);
  if (Number.isFinite(sourceHeight) && sourceHeight < Number(height)) return source;
  return played;
}

const pad = (value: number) => String(value).padStart(2, '0');

export function endClock(remainingS: number, nowMs: number): string {
  const end = new Date(nowMs + Math.max(0, remainingS) * 1000);
  return copy.player.endsAt(end.getHours(), pad(end.getMinutes()));
}

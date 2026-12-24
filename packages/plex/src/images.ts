import type { PlexServerTarget } from './types.ts';

export const IMAGE_SIZE_STEP = 16;

export interface PhotoOptions {
  blur?: number;
  saturation?: number;
  opacity?: number;
  background?: string;
}

const roundUp = (value: number): number =>
  Math.max(IMAGE_SIZE_STEP, Math.ceil(value / IMAGE_SIZE_STEP) * IMAGE_SIZE_STEP);

const percent = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

const HEX_COLOR = /^#?([0-9a-fA-F]{6})$/;

function optionParts(options: PhotoOptions): string[] {
  const parts: string[] = [];
  if (options.blur !== undefined && options.blur > 0) parts.push(`blur=${Math.round(options.blur)}`);
  if (options.saturation !== undefined) parts.push(`saturation=${percent(options.saturation)}`);
  if (options.opacity !== undefined) parts.push(`opacity=${percent(options.opacity)}`);
  const color = options.background === undefined ? null : HEX_COLOR.exec(options.background);
  if (color) parts.push(`background=${color[1].toLowerCase()}`);
  return parts;
}

export function photoUrl(
  target: PlexServerTarget,
  path: string,
  width: number,
  height: number,
  options: PhotoOptions = {},
): string {
  const query = [
    `width=${roundUp(width)}`,
    `height=${roundUp(height)}`,
    'minSize=1',
    ...optionParts(options),
    `url=${encodeURIComponent(path)}`,
    `X-Plex-Token=${encodeURIComponent(target.token)}`,
  ].join('&');
  return `${target.uri.replace(/\/+$/, '')}/photo/:/transcode?${query}`;
}

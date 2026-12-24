export interface ScrollTargetInput {
  offset: number;
  viewport: number;
  top: number;
  bottom: number;
  stops: readonly number[];
  inset: number;
  maxOffset: number;
}

export function scrollTarget({ offset, viewport, top, bottom, stops, inset, maxOffset }: ScrollTargetInput): number {
  const above = top < offset + inset;
  const below = bottom > offset + viewport - inset;
  if (!above && !below) return offset;
  let next = above ? (bottom <= viewport - inset ? 0 : top - inset) : bottom - viewport + inset;
  if (next > 0) {
    const stop = stops.find((candidate) => candidate >= next && top >= candidate + inset);
    if (stop !== undefined) next = stop;
  }
  return Math.min(Math.max(0, next), maxOffset);
}

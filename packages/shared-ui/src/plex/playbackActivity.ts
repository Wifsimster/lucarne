let active = 0;
const listeners = new Set<(playing: boolean) => void>();

export function setPlaybackActive(next: boolean): void {
  const was = active > 0;
  active = next ? active + 1 : Math.max(0, active - 1);
  const now = active > 0;
  if (was !== now) {
    for (const listener of listeners) listener(now);
  }
}

export function isPlaybackActive(): boolean {
  return active > 0;
}

export function onPlaybackActivityChange(listener: (playing: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetPlaybackActivity(): void {
  active = 0;
  listeners.clear();
}

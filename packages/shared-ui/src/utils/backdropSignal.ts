type Listener = (path: string) => void;

const listeners = new Set<Listener>();
let settledPath: string | null = null;

export const backdropSignal = {
  settle(path: string): void {
    settledPath = path;
    listeners.forEach((listener) => listener(path));
  },
  isSettled(path: string): boolean {
    return settledPath === path;
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  reset(): void {
    settledPath = null;
  },
};

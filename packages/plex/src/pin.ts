import { PinAbortedError, PinExpiredError, PlexHttpError } from './errors.ts';
import type { PlexClient } from './client.ts';
import type { PlexPin } from './types.ts';

export const PIN_POLL_INTERVAL_MS = 2000;

export interface WaitForTokenOptions {
  intervalMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });
}

export async function waitForToken(
  client: Pick<PlexClient, 'checkPin'>,
  pin: PlexPin,
  options: WaitForTokenOptions = {},
): Promise<string> {
  const { intervalMs = PIN_POLL_INTERVAL_MS, now = Date.now, sleep: wait = sleep, signal } = options;
  const deadline = now() + pin.expiresIn * 1000;
  while (true) {
    if (signal?.aborted) throw new PinAbortedError();
    if (now() >= deadline) throw new PinExpiredError();
    try {
      const current = await client.checkPin(pin);
      if (current.authToken) return current.authToken;
    } catch (error) {
      if (error instanceof PlexHttpError) {
        if (error.status === 404) throw new PinExpiredError();
        throw error;
      }
    }
    await wait(intervalMs, signal);
  }
}

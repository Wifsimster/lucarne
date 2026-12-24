import type { KeyValueStorage } from './types.ts';

export const CLIENT_ID_KEY = 'lucarne.plex.clientId';

export function generateClientId(random: () => number = Math.random): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const digit = Math.floor(random() * 16);
    return (char === 'x' ? digit : (digit & 0x3) | 0x8).toString(16);
  });
}

export async function loadClientId(
  storage: KeyValueStorage,
  generate: () => string = generateClientId,
): Promise<string> {
  const stored = await storage.getItem(CLIENT_ID_KEY);
  if (stored) return stored;
  const created = generate();
  await storage.setItem(CLIENT_ID_KEY, created);
  return created;
}

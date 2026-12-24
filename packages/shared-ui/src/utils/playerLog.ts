import { redact } from '@lucarne/plex';

export const PLAYER_LOG_TAG = 'LUCARNE_PLAYER';

export function playerLog(event: string, data: Record<string, unknown> = {}): void {
  console.info(`${PLAYER_LOG_TAG} ${redact(JSON.stringify({ event, ...data }))}`);
}

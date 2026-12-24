import type { PlexItem } from '@lucarne/plex';
import type { RootStackParamList } from './types';

export function playParams(item: PlexItem, fromStart: boolean): RootStackParamList['Player'] {
  return { ratingKey: item.ratingKey, offsetMs: fromStart ? 0 : (item.viewOffset ?? 0) };
}

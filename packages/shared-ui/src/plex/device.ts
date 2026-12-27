import { Platform } from 'react-native';
import type { PlexDevice } from '@lucarne/plex';

const PRODUCT = 'lucarne';
const VERSION = '1.7.0';

export const APP_VERSION: string = VERSION;

export function defaultDevice(): PlexDevice {
  const base = { product: PRODUCT, version: VERSION, deviceName: PRODUCT };
  if (Platform.OS === 'web') {
    return { ...base, platform: 'Web', platformVersion: '', device: 'Navigateur' };
  }
  const platformVersion = String(Platform.Version ?? '');
  if (Platform.OS === 'android') {
    return { ...base, platform: 'Android', platformVersion, device: 'Android TV' };
  }
  return { ...base, platform: 'Vega OS', platformVersion, device: 'Fire TV' };
}

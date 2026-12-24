import AsyncStorage from '@react-native-async-storage/async-storage';
import type { KeyValueStorage } from '@lucarne/plex';

export const storage: KeyValueStorage = AsyncStorage;

import { SEARCH_MAX_CHARS } from '@lucarne/plex';
import { Platform } from 'react-native';
import { layout } from '../theme';

const CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export const KEY_ROWS: readonly string[] = Array.from(
  { length: Math.ceil(CHARACTERS.length / layout.search.columns) },
  (_, row) => CHARACTERS.slice(row * layout.search.columns, (row + 1) * layout.search.columns),
);

const LETTER_ENDS: ReadonlySet<string> = new Set(KEY_ROWS.map((row) => row[row.length - 1]));

export type ActionKey = 'space' | 'delete' | 'clear';

export const ACTION_KEYS: readonly ActionKey[] = ['space', 'delete', 'clear'];

export const ACTION_SPAN = 2;

export const isAction = (token: string): token is ActionKey => (ACTION_KEYS as readonly string[]).includes(token);

export const isRightmost = (token: string, enabled: readonly ActionKey[]): boolean =>
  isAction(token) ? enabled[enabled.length - 1] === token : LETTER_ENDS.has(token);

export const keyEnabled = (action: ActionKey, value: string): boolean => {
  if (action === 'space') return value !== '' && !value.endsWith(' ') && value.length < SEARCH_MAX_CHARS;
  return value !== '';
};

export function applyLetter(value: string, letter: string): string {
  if (value.length >= SEARCH_MAX_CHARS) return value;
  return `${value}${letter.toLowerCase()}`;
}

export function applyAction(value: string, action: ActionKey): string {
  if (!keyEnabled(action, value)) return value;
  if (action === 'space') return `${value} `;
  if (action === 'delete') return value.slice(0, -1);
  return '';
}

export function webKeyToToken(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (/^[a-z0-9]$/i.test(event.key)) return event.key.toUpperCase();
  if (event.key === ' ') return 'space';
  if (event.key === 'Backspace') return 'delete';
  return null;
}

export interface WebKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
  stopImmediatePropagation: () => void;
}

interface WebWindow {
  addEventListener: (type: 'keydown', listener: (event: WebKeyEvent) => void, capture: boolean) => void;
  removeEventListener: (type: 'keydown', listener: (event: WebKeyEvent) => void, capture: boolean) => void;
}

export const webWindow = (): WebWindow | undefined =>
  Platform.OS === 'web' ? (globalThis as { window?: WebWindow }).window : undefined;

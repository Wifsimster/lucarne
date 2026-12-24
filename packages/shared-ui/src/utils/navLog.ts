import { focusPace } from './focusPace';

export const NAV_LOG_TAG = 'LUCARNE_NAV';

export type NavAction = 'down' | 'repeat' | 'ignored-repeat' | 'none';

interface LastKey {
  key: string;
  source: string;
  action: NavAction;
  press: number;
  at: number;
}

let last: LastKey = { key: '', source: '', action: 'none', press: 0, at: 0 };
let presses = 0;

const emit = (data: Record<string, unknown>): void => {
  console.info(`${NAV_LOG_TAG} ${JSON.stringify(data)}`);
};

export function noteKey(key: string, source: string, action: NavAction, newPress: boolean): void {
  if (newPress) presses += 1;
  last = { key, source, action, press: presses, at: Date.now() };
  if (action === 'ignored-repeat') emit({ key, source, action, press: presses });
}

export const cell = (index: number, columns: number): string => `${Math.floor(index / columns)}:${index % columns}`;

export function logMove(from: number | null, to: number, columns: number): void {
  const rows = from === null ? 0 : Math.floor(to / columns) - Math.floor(from / columns);
  emit({
    key: last.key,
    source: last.source,
    action: last.action,
    press: last.press,
    from: from === null ? null : cell(from, columns),
    to: cell(to, columns),
    rows,
    ms: last.at === 0 ? null : Date.now() - last.at,
    gap: focusPace.gap(),
  });
}

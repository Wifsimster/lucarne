import { focusPace } from '@lucarne/shared-ui/src/utils/focusPace';
import { logMove, NAV_LOG_TAG } from '@lucarne/shared-ui/src/utils/navLog';

describe('journal de navigation', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('donne l’écart entre deux déplacements de focus pour mesurer la cadence des repeat', () => {
    jest.useFakeTimers();
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    jest.setSystemTime(50_000);
    focusPace.note();
    jest.setSystemTime(50_000 + 237);
    focusPace.note();
    logMove(0, 1, 6);
    const line = info.mock.calls.at(-1)?.[0] as string;
    expect(line.startsWith(`${NAV_LOG_TAG} `)).toBe(true);
    expect(JSON.parse(line.slice(NAV_LOG_TAG.length + 1)).gap).toBe(237);
  });
});

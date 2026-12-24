import {
  createRecoveryBudget,
  createStallWatchdog,
  EARLY_END_MARGIN_S,
  endedEarly,
  RECOVERY_MAX,
  RECOVERY_RESET_S,
  STALL_TIMEOUT_MS,
} from '@lucarne/shared-ui/src/components/player/recovery';

describe('endedEarly', () => {
  it('vrai loin de la fin, faux dans la marge et sans durée connue', () => {
    expect(endedEarly(100, 6720)).toBe(true);
    expect(endedEarly(6720 - EARLY_END_MARGIN_S - 1, 6720)).toBe(true);
    expect(endedEarly(6720 - EARLY_END_MARGIN_S, 6720)).toBe(false);
    expect(endedEarly(6719, 6720)).toBe(false);
    expect(endedEarly(100, 0)).toBe(false);
    expect(endedEarly(100, Number.POSITIVE_INFINITY)).toBe(false);
    expect(endedEarly(100, Number.NaN)).toBe(false);
  });
});

describe('createRecoveryBudget', () => {
  it('accorde RECOVERY_MAX reprises rapprochées puis refuse', () => {
    const budget = createRecoveryBudget();
    for (let i = 0; i < RECOVERY_MAX; i += 1) expect(budget.take(0)).toBe(true);
    expect(budget.take(0)).toBe(false);
  });

  it('se renouvelle après RECOVERY_RESET_S de lecture effective depuis la dernière reprise', () => {
    const budget = createRecoveryBudget();
    for (let i = 0; i < RECOVERY_MAX; i += 1) budget.take(0);
    expect(budget.take(RECOVERY_RESET_S - 1)).toBe(false);
    expect(budget.take(RECOVERY_RESET_S)).toBe(true);
  });

  it('une boucle sans lecture ne se renouvelle jamais', () => {
    const budget = createRecoveryBudget();
    const results = Array.from({ length: 10 }, () => budget.take(0));
    expect(results.filter(Boolean)).toHaveLength(RECOVERY_MAX);
  });
});

describe('createStallWatchdog', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('se déclenche une fois après le délai', () => {
    const onStall = jest.fn();
    const dog = createStallWatchdog(onStall);
    dog.arm();
    dog.arm();
    jest.advanceTimersByTime(STALL_TIMEOUT_MS - 1);
    expect(onStall).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onStall).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(STALL_TIMEOUT_MS * 3);
    expect(onStall).toHaveBeenCalledTimes(1);
  });

  it('un nouvel armement ne repousse pas l’échéance, clear l’annule', () => {
    const onStall = jest.fn();
    const dog = createStallWatchdog(onStall);
    dog.arm();
    jest.advanceTimersByTime(STALL_TIMEOUT_MS / 2);
    dog.arm();
    jest.advanceTimersByTime(STALL_TIMEOUT_MS / 2);
    expect(onStall).toHaveBeenCalledTimes(1);
    dog.arm();
    dog.clear();
    jest.advanceTimersByTime(STALL_TIMEOUT_MS * 2);
    expect(onStall).toHaveBeenCalledTimes(1);
  });
});

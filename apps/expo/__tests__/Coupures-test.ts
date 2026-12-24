import {
  BUFFERING_BUDGET_MS,
  createUnderrunMonitor,
  resetUnderrunMonitors,
  underrunMonitorFor,
  UNDERRUN_COUNT,
  UNDERRUN_WINDOW_MS,
} from '@lucarne/shared-ui/src/components/player/underruns';

describe('moniteur de coupures', () => {
  beforeEach(() => resetUnderrunMonitors());

  it('déclenche au seuil de coupures dans la fenêtre, pas avant', () => {
    const monitor = createUnderrunMonitor();
    const results: boolean[] = [];
    for (let i = 0; i < UNDERRUN_COUNT; i += 1) results.push(monitor.note(i * 1000));
    expect(results).toEqual([false, false, true]);
  });

  it('oublie les coupures plus anciennes que la fenêtre', () => {
    const monitor = createUnderrunMonitor();
    expect(monitor.note(0)).toBe(false);
    expect(monitor.note(1000)).toBe(false);
    expect(monitor.note(UNDERRUN_WINDOW_MS + 1000)).toBe(false);
    expect(monitor.note(UNDERRUN_WINDOW_MS + 2000)).toBe(false);
    expect(monitor.note(UNDERRUN_WINDOW_MS + 3000)).toBe(true);
  });

  it('repart de zéro après un déclenchement et après reset', () => {
    const monitor = createUnderrunMonitor(2, 1000);
    expect(monitor.note(0)).toBe(false);
    expect(monitor.note(10)).toBe(true);
    expect(monitor.note(20)).toBe(false);
    monitor.reset();
    expect(monitor.note(30)).toBe(false);
    expect(monitor.note(40)).toBe(true);
  });

  it('cumule le temps de tampon dans la fenêtre même sans coupures rapprochées', () => {
    const monitor = createUnderrunMonitor();
    expect(monitor.noteBuffering(8000, 0)).toBe(false);
    expect(monitor.noteBuffering(8000, 20000)).toBe(false);
    expect(monitor.noteBuffering(8000, 40000)).toBe(true);
    expect(monitor.noteBuffering(8000, 50000)).toBe(false);
  });

  it('oublie le tampon plus vieux que la fenêtre', () => {
    const monitor = createUnderrunMonitor();
    expect(monitor.noteBuffering(BUFFERING_BUDGET_MS, 0)).toBe(false);
    expect(monitor.noteBuffering(5000, 70000)).toBe(false);
  });

  it('copie directe : 2 coupures en 60 s suffisent, et le compte survit au remontage', () => {
    const first = underrunMonitorFor('42', 'direct');
    expect(first.note(0)).toBe(false);
    const second = underrunMonitorFor('42', 'direct');
    expect(second).toBe(first);
    expect(second.note(45000)).toBe(true);
  });

  it('transcodage : 3 coupures requises, et un autre contenu repart de zéro', () => {
    const monitor = underrunMonitorFor('42', 'transcode');
    expect(monitor.note(0)).toBe(false);
    expect(monitor.note(1000)).toBe(false);
    expect(underrunMonitorFor('43', 'transcode')).not.toBe(monitor);
    expect(underrunMonitorFor('43', 'transcode').note(2000)).toBe(false);
  });
});

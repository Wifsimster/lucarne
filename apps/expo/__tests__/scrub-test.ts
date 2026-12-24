import {
  HOLD_DELAY_MS,
  HOLD_SAFETY_MS,
  HOLD_TICK_MS,
  REPEAT_SILENCE_MS,
  SCRUB_COMMIT_MS,
  TAP_STEP_S,
  createScrubber,
  holdStepS,
} from '@lucarne/shared-ui/src/components/player/scrub';

describe('holdStepS', () => {
  it('accélère par paliers : 10 s, puis 30 s, puis 60 s', () => {
    expect(holdStepS(0)).toBe(10);
    expect(holdStepS(1999)).toBe(10);
    expect(holdStepS(2000)).toBe(30);
    expect(holdStepS(4999)).toBe(30);
    expect(holdStepS(5000)).toBe(60);
    expect(holdStepS(60000)).toBe(60);
  });
});

describe('createScrubber', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const make = (baseS = 100, durationS = 1000, keyUpSeen = true) => {
    const onChange = jest.fn();
    const onCommit = jest.fn();
    const scrubber = createScrubber({ getBaseS: () => baseS, getDurationS: () => durationS, onChange, onCommit });
    if (keyUpSeen) scrubber.noteKeyUp();
    return { scrubber, onChange, onCommit };
  };

  it('un appui court montre la cible tout de suite et saute une fois après le délai', () => {
    const { scrubber, onChange, onCommit } = make();
    scrubber.press(1);
    scrubber.release(1);
    expect(onChange).toHaveBeenLastCalledWith(100 + TAP_STEP_S);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledWith(110);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('les appuis en sens contraire se compensent', () => {
    const { scrubber, onCommit } = make();
    scrubber.press(1);
    scrubber.release(1);
    scrubber.press(-1);
    scrubber.release(-1);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    expect(onCommit).toHaveBeenCalledWith(100);
  });

  it('borne la cible à 0 et à la durée', () => {
    const low = make(5);
    low.scrubber.press(-1);
    low.scrubber.release(-1);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    expect(low.onCommit).toHaveBeenCalledWith(0);
    const high = make(995, 1000);
    high.scrubber.press(1);
    high.scrubber.release(1);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    expect(high.onCommit).toHaveBeenCalledWith(1000);
  });

  it('un appui tenu défile à chaque tick sans sauter, puis saute au relâchement', () => {
    const { scrubber, onChange, onCommit } = make();
    scrubber.press(1);
    jest.advanceTimersByTime(HOLD_DELAY_MS);
    expect(onChange).toHaveBeenLastCalledWith(110);
    jest.advanceTimersByTime(HOLD_TICK_MS);
    expect(onChange).toHaveBeenLastCalledWith(120);
    expect(onCommit).not.toHaveBeenCalled();
    scrubber.release(1);
    expect(onCommit).toHaveBeenCalledWith(120);
    expect(onChange).toHaveBeenLastCalledWith(null);
    jest.advanceTimersByTime(10000);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('reculer en tenant Gauche défile vers l’arrière', () => {
    const { scrubber, onCommit } = make(500);
    scrubber.press(-1);
    jest.advanceTimersByTime(HOLD_DELAY_MS + HOLD_TICK_MS);
    scrubber.release(-1);
    expect(onCommit).toHaveBeenCalledWith(480);
  });

  it('une répétition de la touche avant le délai déclenche le défilement et se termine au silence', () => {
    const { scrubber, onChange, onCommit } = make();
    scrubber.press(1);
    scrubber.press(1);
    expect(onChange).toHaveBeenLastCalledWith(110);
    jest.advanceTimersByTime(REPEAT_SILENCE_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('sans keyUp ni répétition vu, un appui ne fait qu’un pas de 10 s, même au bout de longtemps', () => {
    const { scrubber, onChange, onCommit } = make(100, 1000, false);
    scrubber.press(1);
    expect(onChange).toHaveBeenLastCalledWith(110);
    jest.advanceTimersByTime(HOLD_DELAY_MS + HOLD_TICK_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(110);
    jest.advanceTimersByTime(HOLD_SAFETY_MS);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('sans keyUp mais avec répétitions, le défilement se termine 500 ms après la dernière', () => {
    const { scrubber, onChange, onCommit } = make(100, 1000, false);
    scrubber.press(1);
    jest.advanceTimersByTime(100);
    scrubber.press(1);
    jest.advanceTimersByTime(200);
    scrubber.press(1);
    jest.advanceTimersByTime(200);
    scrubber.press(1);
    expect(onCommit).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith(expect.any(Number));
    jest.advanceTimersByTime(REPEAT_SILENCE_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
    const target = onCommit.mock.calls[0][0];
    expect(target).toBeGreaterThan(110);
    jest.advanceTimersByTime(10000);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('un appui tenu par durée dont le keyUp se perd se termine par le délai de sécurité', () => {
    const { scrubber, onCommit } = make();
    scrubber.press(1);
    jest.advanceTimersByTime(HOLD_DELAY_MS);
    jest.advanceTimersByTime(HOLD_SAFETY_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('un keyUp vu une fois suffit pour que les appuis suivants se tiennent par durée', () => {
    const { scrubber, onChange } = make(100, 1000, false);
    scrubber.press(1);
    scrubber.release(1);
    jest.advanceTimersByTime(SCRUB_COMMIT_MS);
    onChange.mockClear();
    scrubber.press(1);
    expect(onChange).not.toHaveBeenCalled();
    jest.advanceTimersByTime(HOLD_DELAY_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('annuler efface la cible et empêche tout saut', () => {
    const { scrubber, onChange, onCommit } = make();
    scrubber.press(1);
    scrubber.release(1);
    expect(scrubber.isActive()).toBe(true);
    scrubber.cancel();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(scrubber.isActive()).toBe(false);
    jest.advanceTimersByTime(10000);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('annuler pendant un appui tenu arrête le défilement', () => {
    const { scrubber, onChange, onCommit } = make();
    scrubber.press(1);
    jest.advanceTimersByTime(HOLD_DELAY_MS);
    scrubber.cancel();
    const calls = onChange.mock.calls.length;
    jest.advanceTimersByTime(10000);
    expect(onChange.mock.calls.length).toBe(calls);
    expect(onCommit).not.toHaveBeenCalled();
  });
});

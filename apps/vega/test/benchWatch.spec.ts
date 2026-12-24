import {
  IMAGE_TIMEOUT_MS,
  blurredUri,
  hostOf,
  watchImage,
  redact,
} from '../src/bench/watch';

const target = {uri: 'http://192.168.0.10:32400/', token: 'tok en'};

describe('garde de l’écran de mesure (ticket 07.1)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('demande le flou à Plex une seule fois, avec le jeton encodé', () => {
    const uri = blurredUri(target, '/library/metadata/1/art/9', 320, 180, 12);
    expect(uri.startsWith('http://192.168.0.10:32400/photo/:/transcode?')).toBe(
      true,
    );
    expect(uri.match(/blur=12/g)).toHaveLength(1);
    expect(uri).toContain('width=320');
    expect(uri).toContain('height=192');
    expect(uri).toContain('X-Plex-Token=tok%20en');
  });

  it('hostOf ne garde que l’hôte, jamais le jeton', () => {
    expect(hostOf('http://192.168.0.10:32400/photo?X-Plex-Token=x')).toBe(
      '192.168.0.10:32400',
    );
    expect(hostOf('pas une url')).toBe('inconnu');
  });

  it('journalise le chargement de l’image et annule la garde', () => {
    const emit = jest.fn();
    const watch = watchImage('material-plex-blur', emit, 'http://h/p?t=1');
    jest.advanceTimersByTime(250);
    watch.onLoad();
    jest.advanceTimersByTime(IMAGE_TIMEOUT_MS * 2);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith({
      kind: 'image',
      id: 'material-plex-blur',
      event: 'load',
      ms: 250,
    });
  });

  it('journalise l’erreur de chargement une seule fois', () => {
    const emit = jest.fn();
    const watch = watchImage('material-plex-blur', emit, 'http://h/p');
    watch.onError('403');
    watch.onLoad();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0][0]).toMatchObject({
      kind: 'image',
      event: 'error',
      detail: '403',
    });
  });

  it('une image qui ne répond jamais journalise une erreur au lieu de se taire', () => {
    const emit = jest.fn();
    watchImage('material-plex-blur', emit, 'http://192.168.0.10:32400/p?t=1');
    jest.advanceTimersByTime(IMAGE_TIMEOUT_MS);
    expect(emit).toHaveBeenCalledWith({
      kind: 'error',
      id: 'material-plex-blur',
      reason: 'image-timeout',
      timeoutMs: IMAGE_TIMEOUT_MS,
      host: '192.168.0.10:32400',
    });
  });

  it('masque le jeton Plex dans l’erreur journalisée', () => {
    const emit = jest.fn();
    const watch = watchImage('material-plex-blur', emit, 'http://h/p');
    watch.onError(
      'Failed http://h/photo/:/transcode?blur=12&X-Plex-Token=secret123&url=%2Fa 403',
    );
    const logged = JSON.stringify(emit.mock.calls);
    expect(logged).not.toContain('secret123');
    expect(logged).toContain('X-Plex-Token=***');
    expect(redact('?token=abc&x=1')).toBe('?token=***&x=1');
  });

  it('annuler la garde au démontage évite un faux image-timeout', () => {
    const emit = jest.fn();
    const watch = watchImage('material-plex-blur', emit, 'http://h/p');
    watch.cancel();
    jest.advanceTimersByTime(IMAGE_TIMEOUT_MS * 2);
    expect(emit).not.toHaveBeenCalled();
  });
});

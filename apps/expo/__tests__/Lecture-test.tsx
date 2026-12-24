import { MAX_DIRECT_BITRATE_KBPS, type MediaFacts, type PlexItem } from '@lucarne/plex';
import { copy } from '@lucarne/shared-ui/src/copy';
import {
  createFirstFrameWatchdog,
  describeFailure,
  FIRST_FRAME_TIMEOUT_MS,
  type PlaybackFailure,
} from '@lucarne/shared-ui/src/components/player/failure';
import { playParams } from '@lucarne/shared-ui/src/navigation/playParams';
import { playerLog } from '@lucarne/shared-ui/src/utils/playerLog';

const facts: MediaFacts = { container: 'mkv', video: 'hevc', audio: 'eac3', bitrateKbps: 31000, resolution: '4k' };

const VOUVOIEMENT = /(?<![\p{L}\d_])(vous|votre|vos|êtes|pouvez|veuillez|réessayez|patientez)(?![\p{L}\d_])/iu;
const ANGLAIS = /\b(play\w*|exit|back|start|stop|cancel|retry|error|loading|next|skip|resume|watch\w*|ok)\b/i;

const failures: PlaybackFailure[] = [
  { kind: 'refused', reason: 'container', facts },
  { kind: 'refused', reason: 'video', facts },
  { kind: 'refused', reason: 'audio', facts },
  { kind: 'refused', reason: 'hdr', facts },
  { kind: 'refused', reason: 'bitrate', facts },
  { kind: 'refused', reason: 'no-media', facts: null },
  { kind: 'http', probe: { ok: false, status: 404, message: 'HTTP 404' } },
  { kind: 'http', probe: { ok: false, status: null, message: 'délai dépassé' } },
  { kind: 'timeout', stage: 'surface' },
  { kind: 'device', code: 4, message: 'format non pris en charge' },
  { kind: 'player', code: 4, message: 'format non pris en charge' },
  { kind: 'load' },
];

describe('raison d’un échec de lecture', () => {
  it('dit « Ce fichier ne peut pas encore être lu » avec le conteneur refusé et les faits du fichier', () => {
    const view = describeFailure({ kind: 'refused', reason: 'container', facts });
    expect(view.title).toBe('Ce fichier ne peut pas encore être lu');
    expect(view.lines).toEqual([
      'Conteneur MKV pas encore pris en charge (MP4 ou MOV attendus).',
      'Fichier : 4K · HEVC · Dolby Digital Plus · MKV',
    ]);
  });

  it('nomme la cause pour la vidéo, l’audio, le HDR et le débit', () => {
    expect(describeFailure({ kind: 'refused', reason: 'video', facts }).lines[0]).toBe(
      'Vidéo HEVC pas encore prise en charge (H.264 attendu).',
    );
    expect(describeFailure({ kind: 'refused', reason: 'audio', facts }).lines[0]).toBe(
      'Audio Dolby Digital Plus pas encore pris en charge (AAC ou Dolby Digital attendus).',
    );
    expect(describeFailure({ kind: 'refused', reason: 'hdr', facts }).lines[0]).toBe(
      'Image HDR pas encore prise en charge.',
    );
    expect(describeFailure({ kind: 'refused', reason: 'bitrate', facts }).lines[0]).toBe(
      `Débit de 31000 kbit/s au-dessus de la limite de ${MAX_DIRECT_BITRATE_KBPS} kbit/s.`,
    );
  });

  it('rapporte l’erreur HTTP, la coupure réseau, le délai sans image et le refus du lecteur', () => {
    expect(describeFailure({ kind: 'http', probe: { ok: false, status: 404, message: 'HTTP 404' } })).toEqual({
      title: copy.player.failure.server,
      lines: ['Réponse HTTP 404 du serveur.'],
    });
    expect(
      describeFailure({ kind: 'http', probe: { ok: false, status: null, message: 'délai dépassé' } }).lines,
    ).toEqual(['Connexion au serveur impossible : délai dépassé.']);
    expect(describeFailure({ kind: 'timeout', stage: 'surface' })).toEqual({
      title: copy.player.failure.timeout,
      lines: ['Aucune image après 20 s (étape : surface).'],
    });
    expect(describeFailure({ kind: 'device', code: 4, message: 'format non pris en charge' }).lines).toEqual([
      'Erreur du lecteur 4 : format non pris en charge.',
    ]);
  });

  it('ne laisse passer aucun jeton dans le texte affiché', () => {
    const view = describeFailure({
      kind: 'device',
      code: null,
      message: 'échec https://h:32400/library/parts/1/f.mp4?X-Plex-Token=secret123',
    });
    expect(view.lines.join(' ')).not.toContain('secret123');
  });

  it.each(failures.map((f) => [f.kind + ('reason' in f ? `:${f.reason}` : ''), f] as const))(
    'micro-copie correcte pour %s : pas de vouvoiement, pas d’anglais, pas de point d’exclamation',
    (_name, failure) => {
      const view = describeFailure(failure);
      for (const text of [view.title, ...view.lines]) {
        expect(text).not.toMatch(VOUVOIEMENT);
        expect(text).not.toMatch(ANGLAIS);
        expect(text).not.toMatch(/!/);
      }
    },
  );
});

describe('délai sans première image', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('se déclenche après 20 s sans image', () => {
    const onTimeout = jest.fn();
    createFirstFrameWatchdog(onTimeout).arm();
    jest.advanceTimersByTime(FIRST_FRAME_TIMEOUT_MS - 1);
    expect(onTimeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('ne se déclenche pas quand la première image arrive à temps', () => {
    const onTimeout = jest.fn();
    const watchdog = createFirstFrameWatchdog(onTimeout);
    watchdog.arm();
    jest.advanceTimersByTime(5000);
    watchdog.clear();
    jest.advanceTimersByTime(60000);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('repart de zéro quand on le réarme', () => {
    const onTimeout = jest.fn();
    const watchdog = createFirstFrameWatchdog(onTimeout);
    watchdog.arm();
    jest.advanceTimersByTime(15000);
    watchdog.arm();
    jest.advanceTimersByTime(15000);
    expect(onTimeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(5000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});

describe('route vers le lecteur', () => {
  const item = (viewOffset: number | null) => ({ ratingKey: '900', viewOffset }) as PlexItem;

  it('Lire et Depuis le début partent de zéro', () => {
    expect(playParams(item(null), true)).toEqual({ ratingKey: '900', offsetMs: 0 });
    expect(playParams(item(2472000), true)).toEqual({ ratingKey: '900', offsetMs: 0 });
  });

  it('Reprendre part de la position de Plex', () => {
    expect(playParams(item(2472000), false)).toEqual({ ratingKey: '900', offsetMs: 2472000 });
    expect(playParams(item(null), false)).toEqual({ ratingKey: '900', offsetMs: 0 });
  });
});

describe('journal du lecteur', () => {
  it('écrit une ligne LUCARNE_PLAYER sans jamais montrer le jeton', () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    playerLog('player-error', { message: 'échec https://h/x.mp4?X-Plex-Token=abc123&y=1', code: 4 });
    const line = String(info.mock.calls[0][0]);
    info.mockRestore();
    expect(line.startsWith('LUCARNE_PLAYER {')).toBe(true);
    expect(line).not.toContain('abc123');
    expect(line).toContain('"code":4');
  });
});

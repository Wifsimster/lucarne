import type { KeyValueStorage, PlexTrack, PlexTracks } from '@lucarne/plex';
import {
  clearSeriesTracks,
  loadSeriesTracks,
  parsePreferences,
  rememberSeriesTracks,
  resetSeriesTracksForTests,
  SERIES_TRACKS_KEY,
  withSeriesTracks,
} from '@lucarne/shared-ui/src/plex/seriesTracks';

const track = (
  id: number,
  kind: 'audio' | 'subtitle',
  languageCode: string,
  extra: Partial<PlexTrack> = {},
): PlexTrack => ({
  id,
  kind,
  language: null,
  languageCode,
  title: null,
  displayTitle: null,
  codec: null,
  channels: null,
  forced: false,
  hearingImpaired: false,
  isDefault: false,
  selected: false,
  key: null,
  format: null,
  delivery: null,
  ...extra,
});

const episodeTracks = (offset: number, subtitleId: number | null = null): PlexTracks => ({
  partId: 500 + offset,
  audio: [track(offset + 1, 'audio', 'jpn'), track(offset + 2, 'audio', 'fra')],
  subtitles: [
    track(offset + 10, 'subtitle', 'fra', { forced: true }),
    track(offset + 11, 'subtitle', 'fra'),
    track(offset + 12, 'subtitle', 'eng'),
  ],
  audioId: offset + 1,
  subtitleId,
});

const episode = (series: string | null) => ({ type: 'episode' as const, grandparentRatingKey: series });
const movie = { type: 'movie' as const, grandparentRatingKey: null };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage: KeyValueStorage = {
    getItem: jest.fn(async (key: string) => data[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data[key] = value;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete data[key];
    }),
  };
  return { storage, data };
}

beforeEach(() => resetSeriesTracksForTests());

describe('sous-titres et audio gardés pour toute la série', () => {
  it('un choix dans un épisode s’applique aux autres épisodes de la série', () => {
    const { storage } = memoryStorage();
    rememberSeriesTracks(episode('s1'), episodeTracks(0), { audioId: 1, subtitleId: 11 }, storage);
    expect(withSeriesTracks(episode('s1'), episodeTracks(100))).toMatchObject({ audioId: 101, subtitleId: 111 });
  });

  it('retrouve la piste par langue, forcés et SDH, pas par identifiant', () => {
    const { storage } = memoryStorage();
    rememberSeriesTracks(episode('s1'), episodeTracks(0), { audioId: 2, subtitleId: 10 }, storage);
    expect(withSeriesTracks(episode('s1'), episodeTracks(100))).toMatchObject({ audioId: 102, subtitleId: 110 });
  });

  it('Aucun est gardé aussi, même si Plex avait un sous-titre sur l’épisode suivant', () => {
    const { storage } = memoryStorage();
    rememberSeriesTracks(episode('s1'), episodeTracks(0, 12), { audioId: 1, subtitleId: null }, storage);
    expect(withSeriesTracks(episode('s1'), episodeTracks(100, 112))).toMatchObject({ subtitleId: null });
  });

  it('langue absente de l’épisode : le choix de Plex reste', () => {
    const { storage } = memoryStorage();
    const withGerman: PlexTracks = {
      ...episodeTracks(0),
      subtitles: [track(20, 'subtitle', 'deu')],
    };
    rememberSeriesTracks(episode('s1'), withGerman, { audioId: 1, subtitleId: 20 }, storage);
    const next = episodeTracks(100, 112);
    expect(withSeriesTracks(episode('s1'), next)).toBe(next);
  });

  it('une autre série, un film ou une série sans clé ne sont pas touchés', () => {
    const { storage } = memoryStorage();
    rememberSeriesTracks(episode('s1'), episodeTracks(0), { audioId: 2, subtitleId: 11 }, storage);
    const tracks = episodeTracks(100);
    expect(withSeriesTracks(episode('s2'), tracks)).toBe(tracks);
    expect(withSeriesTracks(movie, tracks)).toBe(tracks);
    rememberSeriesTracks(movie, episodeTracks(0), { audioId: 2, subtitleId: 11 }, storage);
    rememberSeriesTracks(episode(null), episodeTracks(0), { audioId: 2, subtitleId: 11 }, storage);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('gardé au redémarrage de l’appli, et effacé à la déconnexion', async () => {
    const first = memoryStorage();
    rememberSeriesTracks(episode('s1'), episodeTracks(0), { audioId: 1, subtitleId: 11 }, first.storage);
    await Promise.resolve();
    resetSeriesTracksForTests();
    await loadSeriesTracks(first.storage);
    expect(withSeriesTracks(episode('s1'), episodeTracks(100))).toMatchObject({ subtitleId: 111 });
    await clearSeriesTracks(first.storage);
    expect(first.data[SERIES_TRACKS_KEY]).toBeUndefined();
    const tracks = episodeTracks(100);
    expect(withSeriesTracks(episode('s1'), tracks)).toBe(tracks);
  });

  it('une valeur stockée illisible est ignorée', () => {
    expect(parsePreferences('pas du json')).toEqual({});
    expect(parsePreferences('[1,2]')).toEqual({});
    expect(parsePreferences(JSON.stringify({ s1: { subtitle: 'none' }, s2: { audio: 3 } }))).toEqual({
      s1: { subtitle: 'none' },
    });
  });
});

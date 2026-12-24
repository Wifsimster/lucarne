import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { parseItem, parseTracks, playbackTracks, type PlexItem, type PlexTracks } from '@lucarne/plex';
import { colors, ux } from '@lucarne/shared-ui';
import { copy } from '@lucarne/shared-ui/src/copy';
import { TRACK_ROW_HEIGHT } from '@lucarne/shared-ui/src/components/TrackRow';
import { trackLabel, trackText } from '@lucarne/shared-ui/src/format';
import TracksSheet from '@lucarne/shared-ui/src/components/TracksSheet';
import {
  audioIndexOf,
  changeKind,
  choiceOf,
  initialPlaybackTracks,
  burnTextSubtitles,
  sideSubtitles,
  withForcedBurn,
} from '@lucarne/shared-ui/src/components/player/trackChange';
import { expectMicroCopyOf, stringsOf } from '../test-support/microCopy';
import { expectFocused, press, SupportedKeys } from '../test-support/remote';

const stream = (id: number, streamType: number, extra: Record<string, unknown>) => ({ id, streamType, ...extra });

const raw = {
  ratingKey: '42',
  type: 'movie',
  title: 'Titre',
  Media: [
    {
      id: 1,
      container: 'mkv',
      videoCodec: 'h264',
      Part: [
        {
          id: 23,
          key: '/library/parts/23/1/file.mkv',
          Stream: [
            stream(1, 1, { codec: 'h264' }),
            stream(198, 2, {
              codec: 'dca',
              channels: 8,
              language: 'Anglais',
              languageCode: 'eng',
              displayTitle: 'Anglais (DTS 7.1)',
              selected: true,
            }),
            stream(199, 2, {
              codec: 'ac3',
              channels: 2,
              language: 'Anglais',
              languageCode: 'eng',
              displayTitle: 'Anglais (AC3 Stéréo)',
              title: 'Commentary with Roger Moore',
            }),
            stream(200, 2, {
              codec: 'aac',
              channels: 2,
              language: 'Français',
              languageCode: 'fra',
              displayTitle: 'Français (AAC Stéréo)',
            }),
            stream(201, 3, {
              codec: 'pgs',
              language: 'Anglais',
              languageCode: 'eng',
              displayTitle: 'Anglais',
              title: 'SDH',
              hearingImpaired: true,
            }),
            stream(202, 3, {
              codec: 'srt',
              format: 'srt',
              key: '/library/streams/83232',
              language: 'Français',
              languageCode: 'fra',
              displayTitle: 'Français',
              forced: 1,
            }),
          ],
        },
      ],
    },
  ],
};

const rowTitleColor = (id: string) => {
  const row = screen.getByTestId(id);
  const [title] = within(row).getAllByText(/./);
  return StyleSheet.flatten(title!.props.style).color;
};

const expectRowFocused = (id: string, title: string) => {
  expect(within(screen.getByTestId(id)).getByText(title)).toHaveStyle({ color: colors.onFocusFill });
};

const item = (): PlexItem => parseItem(raw) as PlexItem;
const tracks = (): PlexTracks => parseTracks(item()) as PlexTracks;

describe('libellés des pistes', () => {
  it('ligne de piste : langue et qualificatif en titre, format en détail', () => {
    const t = tracks();
    expect(trackText(t.audio[0]!)).toEqual({ title: 'Anglais', detail: 'DTS 7.1' });
    expect(trackText(t.audio[1]!)).toEqual({
      title: 'Anglais · Commentaire',
      detail: 'Dolby Digital stéréo · Roger Moore',
    });
    expect(trackText(t.subtitles[0]!)).toEqual({ title: 'Anglais · SDH', detail: 'PGS' });
    expect(trackText(t.subtitles[1]!)).toEqual({ title: 'Français · Forcés', detail: 'SRT' });
  });

  it('ajoute titre, forcés, malentendants et incrusté sans doubler le nom', () => {
    const t = tracks();
    expect(trackLabel({ ...t.audio[1]!, title: 'Commentaire' })).toBe('Anglais (AC3 Stéréo) · Commentaire');
    expect(trackLabel(t.subtitles[0]!)).toBe('Anglais · SDH · malentendants · incrusté');
    expect(trackLabel(t.subtitles[1]!)).toBe('Français · forcés');
  });

  it('ne répète ni la langue, ni le codec, ni les canaux du titre de version', () => {
    const t = tracks();
    const audio = {
      ...t.audio[0]!,
      displayTitle: 'Français (AC3 5.1)',
      language: 'Français',
      languageCode: 'fra',
      codec: 'ac3',
      channels: 6,
      title: 'FR VFi : AC3 5.1',
    };
    expect(trackLabel(audio)).toBe('Français (AC3 5.1) · VFi');
    const subtitle = {
      ...t.subtitles[1]!,
      displayTitle: 'Français',
      language: 'Français',
      languageCode: 'fra',
      title: 'FR Full : SRT',
      forced: false,
      delivery: 'text' as const,
    };
    expect(trackLabel(subtitle)).toBe('Français · Full');
    expect(trackLabel({ ...subtitle, title: 'FR : SRT' })).toBe('Français');
  });

  it('affiche Langue inconnue quand Plex ne donne aucune langue', () => {
    const t = tracks();
    const unknown = { ...t.subtitles[1]!, displayTitle: 'Unknown', language: null, languageCode: null, forced: false };
    expect(trackLabel(unknown)).toBe(copy.tracks.unknown);
    expect(trackLabel({ ...unknown, displayTitle: 'Unknown (SRT)' })).toBe('Langue inconnue (SRT)');
  });

  it('retombe sur la langue, puis sur Langue inconnue', () => {
    const t = tracks();
    expect(trackLabel({ ...t.audio[0]!, displayTitle: null, language: 'Italien' })).toBe('Italien');
    expect(trackLabel({ ...t.audio[0]!, displayTitle: null, language: null })).toBe(copy.tracks.unknown);
  });
});

describe('changement de piste selon le mode de lecture', () => {
  const t = tracks();
  const base = choiceOf(t);

  it('rien à faire quand le choix ne change pas', () => {
    expect(changeKind('direct', t, base, base)).toBe('none');
  });

  it('audio en lecture directe : dans le lecteur', () => {
    expect(changeKind('direct', t, base, { ...base, audioId: 200 })).toBe('audio');
  });

  it('audio en flux serveur : relance du flux', () => {
    expect(changeKind('directStream', t, base, { ...base, audioId: 200 })).toBe('restart');
    expect(changeKind('transcode', t, base, { ...base, audioId: 200 })).toBe('restart');
  });

  it('sous-titre texte ou aucun : dans le lecteur, sans relance', () => {
    expect(changeKind('direct', t, base, { ...base, subtitleId: 202 })).toBe('subtitle-text');
    expect(changeKind('transcode', t, base, { ...base, subtitleId: 202 })).toBe('subtitle-text');
    expect(changeKind('direct', t, { ...base, subtitleId: 202 }, { ...base, subtitleId: null })).toBe('subtitle-off');
  });

  it('sous-titre image : relance en transcodage, et au retrait', () => {
    expect(changeKind('direct', t, base, { ...base, subtitleId: 201 })).toBe('restart');
    expect(changeKind('transcode', t, { ...base, subtitleId: 201 }, { ...base, subtitleId: null })).toBe('restart');
    expect(changeKind('transcode', t, { ...base, subtitleId: 201 }, { ...base, subtitleId: 202 })).toBe('restart');
  });

  it('retrouve la position de la piste audio dans le fichier', () => {
    expect(audioIndexOf(t, 198)).toBe(0);
    expect(audioIndexOf(t, 200)).toBe(2);
    expect(audioIndexOf(t, 999)).toBe(-1);
  });
});

describe('sous-titre texte forcé en incrustation', () => {
  const forced = new Set([202]);

  it('le sous-titre forcé se traite comme une image : relance, y compris au retrait', () => {
    const t = withForcedBurn(tracks(), forced);
    const base = choiceOf(t);
    expect(changeKind('direct', t, base, { ...base, subtitleId: 202 })).toBe('restart');
    expect(changeKind('direct', t, { ...base, subtitleId: 202 }, { ...base, subtitleId: null })).toBe('restart');
    expect(playbackTracks(t, 198, 202)).toEqual({ audioStreamID: 198, subtitleStreamID: 202, burnSubtitle: true });
    expect(playbackTracks(t, 198, null)).toEqual({ audioStreamID: 198, subtitleStreamID: 0 });
  });

  it('sans forçage, rien ne change', () => {
    const t = tracks();
    expect(withForcedBurn(t, new Set())).toBe(t);
  });

  it('sur le web, tout sous-titre texte est incrusté', () => {
    const t = burnTextSubtitles(tracks());
    expect(t?.subtitles.map((s) => s.delivery)).toEqual(['burn', 'burn']);
    expect(burnTextSubtitles(null)).toBeNull();
  });

  it('Android TV : la liste proposée au lecteur ne dépend pas du choix', () => {
    const t = tracks();
    expect(sideSubtitles(t, 'https://h:32400', 'j').map((s) => s.id)).toEqual([202]);
    expect(sideSubtitles({ ...t, subtitleId: 201 }, 'https://h:32400', 'j')).toEqual(
      sideSubtitles({ ...t, subtitleId: null }, 'https://h:32400', 'j'),
    );
  });
});

describe('pistes demandées au départ', () => {
  it('rien de particulier quand la première piste est choisie et aucun sous-titre', () => {
    expect(initialPlaybackTracks(tracks())).toEqual({});
    expect(initialPlaybackTracks(null)).toEqual({});
  });

  it('reprend le choix gardé par Plex : audio différent ou sous-titre', () => {
    const t = tracks();
    expect(initialPlaybackTracks({ ...t, audioId: 200 })).toEqual({ audioStreamID: 200, subtitleStreamID: 0 });
    expect(initialPlaybackTracks({ ...t, subtitleId: 201 })).toEqual({
      audioStreamID: 198,
      subtitleStreamID: 201,
      burnSubtitle: true,
    });
  });
});

describe('feuille Audio et sous-titres', () => {
  const setup = (overrides: Partial<React.ComponentProps<typeof TracksSheet>> = {}) => {
    const props = {
      tracks: tracks(),
      audioId: 198 as number | null,
      subtitleId: null as number | null,
      onAudio: jest.fn(),
      onSubtitle: jest.fn(),
      onClose: jest.fn(),
      ...overrides,
    };
    render(<TracksSheet {...props} />);
    return props;
  };

  it('liste les pistes audio, Aucun et les sous-titres, focus sur l’audio choisi', () => {
    setup({ audioId: 200 });
    expect(screen.getByText(copy.tracks.title)).toBeTruthy();
    expect(screen.getByText(copy.tracks.none)).toBeTruthy();
    expect(screen.getByText('DTS 7.1')).toBeTruthy();
    expect(screen.getByText('Français · Forcés')).toBeTruthy();
    expectRowFocused('tracks-audio-200', 'Français');
    expect(rowTitleColor('tracks-audio-198')).not.toBe(colors.onFocusFill);
  });

  it('OK sur une piste audio la choisit', async () => {
    const props = setup();
    expectRowFocused('tracks-audio-198', 'Anglais');
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(props.onAudio).toHaveBeenCalledWith(199);
    expect(props.onSubtitle).not.toHaveBeenCalled();
  });

  it('Droite passe aux sous-titres, OK choisit Aucun puis un sous-titre', async () => {
    const props = setup({ subtitleId: 202 });
    await press(SupportedKeys.Right);
    expectFocused(copy.tracks.none);
    await press(SupportedKeys.Enter);
    expect(props.onSubtitle).toHaveBeenLastCalledWith(null);
    await press(SupportedKeys.Down);
    await press(SupportedKeys.Enter);
    expect(props.onSubtitle).toHaveBeenLastCalledWith(201);
  });

  it('Retour ferme la feuille', async () => {
    const props = setup();
    await press(SupportedKeys.Back);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('montre la piste choisie comme sélectionnée', () => {
    setup({ audioId: 199, subtitleId: 202 });
    expect(screen.getByTestId('tracks-audio-199').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('tracks-audio-198').props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByTestId('tracks-subtitle-202').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('tracks-subtitle-none').props.accessibilityState).toEqual({ selected: false });
  });

  it('sans piste audio, le focus va à Aucun', () => {
    const t = tracks();
    setup({ tracks: { ...t, audio: [], audioId: null }, audioId: null });
    expect(screen.queryByTestId('tracks-audio')).toBeNull();
    expectFocused(copy.tracks.none);
  });

  it('affiche l’avis quand le choix n’a pas pu être gardé', () => {
    setup({ notice: copy.tracks.saveFailed });
    expect(screen.getByTestId('tracks-notice')).toHaveTextContent(copy.tracks.saveFailed);
  });

  it('micro-copie : pas de vouvoiement, de mot anglais ni de point d’exclamation', () => {
    expectMicroCopyOf(stringsOf(copy.tracks));
    expectMicroCopyOf([copy.player.tracks]);
  });
});

describe('hauteur de la liste de la feuille', () => {
  const film = (): PlexTracks => {
    const langs = ['Anglais', 'Espagnol', 'Portugais', 'Italien', 'Allemand'];
    const streams = [
      stream(1, 1, { codec: 'h264' }),
      ...langs.map((l, i) =>
        stream(10 + i, 2, { codec: i === 0 ? 'aac' : 'ac3', channels: 6, displayTitle: `${l} (5.1)` }),
      ),
      ...langs.map((l, i) => stream(20 + i, 3, { codec: 'srt', key: `/library/streams/${i}`, displayTitle: l })),
    ];
    const media = [{ ...raw.Media[0]!, Part: [{ ...raw.Media[0]!.Part[0]!, Stream: streams }] }];
    return parseTracks(parseItem({ ...raw, Media: media }) as PlexItem) as PlexTracks;
  };

  it('affiche toutes les lignes audio et sous-titres d’un film à plusieurs pistes', () => {
    render(
      <TracksSheet
        tracks={film()}
        audioId={10}
        subtitleId={null}
        onAudio={jest.fn()}
        onSubtitle={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    for (let i = 0; i < 5; i += 1) {
      expect(screen.getByTestId(`tracks-audio-${10 + i}`)).toBeTruthy();
      expect(screen.getByTestId(`tracks-subtitle-${20 + i}`)).toBeTruthy();
    }
    expect(screen.getByTestId('tracks-subtitle-none')).toBeTruthy();
  });

  it.each(['tracks-audio-list', 'tracks-subtitles-list'])(
    'la liste %s garde sa hauteur dans une feuille sans hauteur propre (Yoga ignore height quand flexBasis vaut 0)',
    (id) => {
      render(
        <TracksSheet
          tracks={film()}
          audioId={10}
          subtitleId={null}
          onAudio={jest.fn()}
          onSubtitle={jest.fn()}
          onClose={jest.fn()}
        />,
      );
      const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(style.height).toBeGreaterThan(0);
      expect(style.flexBasis).toBe(style.height);
      expect(style.flexGrow).toBe(0);
      expect(style.flexShrink).toBe(0);
    },
  );
});

describe('rangées de la feuille', () => {
  const many = (): PlexTracks => {
    const langs = ['eng', 'fra', 'deu', 'spa', 'ita', 'jpn', 'por', 'nld'];
    const streams = [
      stream(1, 1, { codec: 'h264' }),
      stream(10, 2, {
        codec: 'opus',
        channels: 6,
        language: 'English',
        languageCode: 'eng',
        displayTitle: 'English (UK) (OPUS 5.1)',
        title: '[5.1 OPUS]',
        selected: true,
      }),
      stream(11, 2, {
        codec: 'opus',
        channels: 2,
        language: 'English',
        languageCode: 'eng',
        displayTitle: 'English (UK) (OPUS Stereo)',
        title: 'Commentary with Roger Moore and a very long list of other participants of the crew [2.0 OPUS]',
      }),
      ...langs.map((code, i) =>
        stream(20 + i, 3, { codec: 'srt', format: 'srt', language: code, languageCode: code, displayTitle: code }),
      ),
    ];
    const media = [{ ...raw.Media[0]!, Part: [{ ...raw.Media[0]!.Part[0]!, Stream: streams }] }];
    return parseTracks(parseItem({ ...raw, Media: media }) as PlexItem) as PlexTracks;
  };

  const show = (props: Partial<React.ComponentProps<typeof TracksSheet>> = {}) =>
    render(
      <TracksSheet
        tracks={many()}
        audioId={10}
        subtitleId={null}
        onAudio={jest.fn()}
        onSubtitle={jest.fn()}
        onClose={jest.fn()}
        {...props}
      />,
    );

  const rowStyle = (id: string) => {
    let node = within(screen.getByTestId(id)).getAllByText(/./)[0]!.parent;
    while (node && StyleSheet.flatten(node.props.style)?.height === undefined) node = node.parent;
    return StyleSheet.flatten(node!.props.style);
  };

  it('toutes les rangées ont la même hauteur fixe, quelle que soit la longueur du libellé', () => {
    show();
    const ids = [
      'tracks-audio-10',
      'tracks-audio-11',
      'tracks-subtitle-none',
      'tracks-subtitle-20',
      'tracks-subtitle-27',
    ];
    const heights = ids.map((id) => rowStyle(id).height);
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBeGreaterThan(0);
    expect(StyleSheet.flatten(screen.getByTestId('tracks-audio-10').props.style).height).toBe(heights[0]);
  });

  it('libellés sur une seule ligne, finissant par une ellipse', () => {
    show();
    for (const text of within(screen.getByTestId('tracks-audio-11')).getAllByText(/./)) {
      expect(text.props.numberOfLines).toBe(1);
    }
    expect(within(screen.getByTestId('tracks-audio-11')).getByText('Anglais · Commentaire')).toBeTruthy();
  });

  it('format et nettoyage : pas de crochets, pas de « incrusté »', () => {
    show();
    expect(screen.getByText('Royaume-Uni · Opus 5.1')).toBeTruthy();
    expect(screen.queryByText(/incrust|\[|OPUS/)).toBeNull();
  });

  it('la coche n’apparaît que sur la piste choisie', () => {
    show({ audioId: 11, subtitleId: 21 });
    expect(within(screen.getByTestId('tracks-audio-11')).queryByTestId('track-check')).toBeTruthy();
    expect(within(screen.getByTestId('tracks-audio-10')).queryByTestId('track-check')).toBeNull();
    expect(within(screen.getByTestId('tracks-subtitle-21')).queryByTestId('track-check')).toBeTruthy();
    expect(within(screen.getByTestId('tracks-subtitle-none')).queryByTestId('track-check')).toBeNull();
  });

  it('choisi et focalisé se distinguent : accent et coche contre fond plein', async () => {
    show({ subtitleId: 21 });
    expect(rowTitleColor('tracks-subtitle-21')).toBe(colors.accent);
    expect(rowStyle('tracks-subtitle-21').backgroundColor).toBe('transparent');
    expectRowFocused('tracks-audio-10', 'Anglais');
    expect(rowStyle('tracks-audio-10').backgroundColor).toBe(colors.focusFill);
    const fontSize = (id: string) =>
      StyleSheet.flatten(within(screen.getByTestId(id)).getAllByText(/./)[0]!.props.style).fontSize;
    expect(fontSize('tracks-audio-10')).toBe(fontSize('tracks-subtitle-21'));
  });

  it('la liste montre un nombre entier de rangées, jamais une rangée coupée', () => {
    show();
    const list = StyleSheet.flatten(screen.getByTestId('tracks-subtitles-list').props.style);
    expect(list.height).toBe(ux(5 * TRACK_ROW_HEIGHT + 4 * 8));
  });

  it('dégradé du bas seulement quand il reste des rangées, et plus au bout', async () => {
    show();
    expect(screen.queryByTestId('tracks-audio-fade')).toBeNull();
    expect(screen.getByTestId('tracks-subtitles-fade')).toBeTruthy();
    await press(SupportedKeys.Right);
    for (let i = 0; i < 8; i += 1) await press(SupportedKeys.Down);
    expect(screen.queryByTestId('tracks-subtitles-fade')).toBeNull();
  });

  it('indice discret sur la relance seulement quand des sous-titres incrustés existent et que la lecture est en cours', () => {
    const t = many();
    const burn = { ...t, subtitles: t.subtitles.map((s, i) => (i === 0 ? { ...s, delivery: 'burn' as const } : s)) };
    const { unmount } = show({ tracks: burn, restartHint: true });
    expect(screen.getByTestId('tracks-subtitles-footnote')).toHaveTextContent(copy.tracks.restartHint);
    unmount();
    show({ tracks: burn });
    expect(screen.queryByTestId('tracks-subtitles-footnote')).toBeNull();
  });

  it('pas d’indice quand il est permis mais qu’aucun sous-titre n’est incrusté', () => {
    const t = many();
    const text = { ...t, subtitles: t.subtitles.map((s) => ({ ...s, delivery: 'text' as const })) };
    show({ tracks: text, restartHint: true });
    expect(screen.queryByTestId('tracks-subtitles-footnote')).toBeNull();
  });
});

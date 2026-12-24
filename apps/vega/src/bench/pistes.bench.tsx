import React, {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {PlexTrack, PlexTracks} from '@lucarne/plex';
import {colors, space, textStyle, ux} from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import TracksSheet from '@lucarne/shared-ui/src/components/TracksSheet';
import {filmReel} from '@lucarne/shared-ui/src/dev/pistesFixtures';
import {logBench} from './log';

const VARIANT_MS = 24000;
const STEP_MS = 900;

const LANGUAGES: ReadonlyArray<readonly [string, string]> = [
  ['Français', 'fra'],
  ['Anglais', 'eng'],
  ['Allemand', 'deu'],
  ['Espagnol', 'spa'],
  ['Italien', 'ita'],
  ['Japonais', 'jpn'],
  ['Portugais', 'por'],
  ['Néerlandais', 'nld'],
  ['Suédois', 'swe'],
  ['Danois', 'dan'],
  ['Polonais', 'pol'],
  ['Tchèque', 'ces'],
  ['Hongrois', 'hun'],
  ['Coréen', 'kor'],
];

const track = (
  id: number,
  kind: PlexTrack['kind'],
  index: number,
): PlexTrack => ({
  id,
  kind,
  language: LANGUAGES[index % LANGUAGES.length][0],
  languageCode: LANGUAGES[index % LANGUAGES.length][1],
  title: null,
  displayTitle: null,
  codec: kind === 'audio' ? 'eac3' : 'srt',
  channels: kind === 'audio' ? 6 : null,
  forced: false,
  hearingImpaired: false,
  isDefault: index === 0,
  selected: index === 0,
  key: null,
  format: null,
  delivery: null,
});

const tracksOf = (audio: number, subtitles: number): PlexTracks => ({
  partId: 1,
  audio: Array.from({length: audio}, (_, i) => track(100 + i, 'audio', i)),
  subtitles: Array.from({length: subtitles}, (_, i) =>
    track(200 + i, 'subtitle', i),
  ),
  audioId: 100,
  subtitleId: null,
});

const named = (
  id: number,
  kind: PlexTrack['kind'],
  fields: Partial<PlexTrack>,
): PlexTrack => ({
  ...track(id, kind, 0),
  isDefault: false,
  selected: false,
  ...fields,
});

const LIBELLES: PlexTracks = {
  partId: 1,
  audio: [
    named(100, 'audio', {
      displayTitle: 'Français (AC3 5.1)',
      title: 'FR VFi : AC3 5.1',
      codec: 'ac3',
      selected: true,
    }),
    named(101, 'audio', {
      language: 'Anglais',
      languageCode: 'eng',
      displayTitle: 'Anglais (DTS 5.1)',
      title: 'ENG VO : DTS 5.1',
      codec: 'dca',
    }),
    named(102, 'audio', {
      language: 'Anglais',
      languageCode: 'eng',
      displayTitle: 'Anglais (AC3 Stéréo)',
      title: 'Commentaire',
      codec: 'ac3',
      channels: 2,
    }),
  ],
  subtitles: [
    named(200, 'subtitle', {
      displayTitle: 'Français',
      title: 'FR Full : SRT',
      delivery: 'text',
    }),
    named(201, 'subtitle', {
      language: 'Anglais',
      languageCode: 'eng',
      displayTitle: 'Anglais',
      title: 'ENG Full : SRT',
      delivery: 'text',
    }),
    named(202, 'subtitle', {
      language: null,
      languageCode: null,
      displayTitle: 'Unknown',
      codec: 'srt',
      delivery: 'text',
    }),
    named(203, 'subtitle', {
      language: 'Anglais',
      languageCode: 'eng',
      displayTitle: 'Anglais',
      title: 'SDH',
      codec: 'pgs',
      hearingImpaired: true,
      delivery: 'burn',
    }),
  ],
  audioId: 100,
  subtitleId: null,
};

const VARIANTS = [
  {id: 'libelles', tracks: LIBELLES, presses: 0},
  {id: 'cinq-cinq', tracks: tracksOf(5, 5), presses: 0},
  {id: 'longue-liste', tracks: tracksOf(14, 14), presses: 16},
  {id: 'film-trois-audios', tracks: filmReel(), presses: 12},
] as const;

const noop = () => undefined;

export default function PistesPreview() {
  const [index, setIndex] = useState(0);
  const variant = VARIANTS[index];
  useEffect(() => {
    const timer = setInterval(
      () => setIndex((value) => (value + 1) % VARIANTS.length),
      VARIANT_MS,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    logBench({scene: 'pistes', variant: variant.id});
    let presses = 0;
    const timer = setInterval(() => {
      if (presses >= variant.presses) {
        clearInterval(timer);
        return;
      }
      presses += 1;
      RemoteControlManager.emitKeyDown(SupportedKeys.Down);
      logBench({scene: 'pistes', variant: variant.id, press: presses});
    }, STEP_MS);
    return () => {
      clearInterval(timer);
    };
  }, [variant]);
  return (
    <View style={styles.root}>
      <TracksSheet
        key={variant.id}
        tracks={variant.tracks}
        audioId={variant.tracks.audioId}
        subtitleId={variant.tracks.subtitleId}
        onAudio={noop}
        onSubtitle={noop}
        onClose={noop}
        restartHint
      />
      <Text style={styles.tag}>{`LUCARNE_BENCH pistes ${variant.id}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
  tag: {
    ...textStyle('meta'),
    position: 'absolute',
    top: ux(space.xs),
    right: ux(space.sm),
    color: colors.text,
    zIndex: 40,
  },
});

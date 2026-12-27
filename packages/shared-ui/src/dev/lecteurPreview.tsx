import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { PlexChapter } from '@lucarne/plex';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import ScrubOverlay from '../components/player/ScrubOverlay';
import VideoOverlay from '../components/player/VideoOverlay';
import { colors } from '../theme';

export type LecteurApercu = 'lecteur' | 'lecteur-episode' | 'lecteur-defilement' | 'lecteur-pire';

const DURATION_S = 6480;
const chaptersEvery = (stepS: number, count: number, titles: readonly string[]): PlexChapter[] =>
  Array.from({ length: count }, (_, index) => ({
    startMs: index * stepS * 1000,
    title: titles.length > 0 ? titles[index % titles.length] : `Chapter ${index + 1}`,
  }));
const CHAPTERS: Record<LecteurApercu, PlexChapter[]> = {
  lecteur: chaptersEvery(540, 12, ['Le port', 'La lettre', 'Une promesse', 'Le départ', 'La tempête']),
  'lecteur-episode': chaptersEvery(1080, 6, []),
  'lecteur-defilement': chaptersEvery(540, 12, ['Le port', 'La lettre', 'Une promesse', 'Le départ', 'La tempête']),
  'lecteur-pire': chaptersEvery(720, 50, [
    'Un titre de chapitre parfaitement interminable que personne n’a pris la peine de raccourcir avant de graver le disque, suite et fin de la première partie',
  ]),
};
const noop = () => undefined;

const VARIANTS: Record<
  LecteurApercu,
  {
    title: string;
    subtitle: string | null;
    quality: string | null;
    currentTime: number;
    paused: boolean;
    next: boolean;
    scrub: boolean;
  }
> = {
  lecteur: {
    title: 'Les Lumières de la ville basse',
    subtitle: null,
    quality: '1080p',
    currentTime: 2472,
    paused: true,
    next: false,
    scrub: false,
  },
  'lecteur-episode': {
    title: 'Le Bureau des affaires classées',
    subtitle: 'S2 · É4 · Une longue nuit au commissariat',
    quality: '720p',
    currentTime: 1180,
    paused: false,
    next: true,
    scrub: false,
  },
  'lecteur-defilement': {
    title: 'Les Lumières de la ville basse',
    subtitle: null,
    quality: '4K',
    currentTime: 3320,
    paused: false,
    next: false,
    scrub: true,
  },
  'lecteur-pire': {
    title:
      'Les Aventures extraordinaires et parfaitement interminables du capitaine Archibald dans les mers du Sud, version restaurée',
    subtitle: 'S12 · É148 · Un titre d’épisode qui ne tient pas sur une ligne et continue encore longtemps après',
    quality: 'SD',
    currentTime: 35999,
    paused: true,
    next: true,
    scrub: false,
  },
};

export default function LecteurPreview({ name, frame }: { name: LecteurApercu; frame: string }) {
  const variant = VARIANTS[name];
  const duration = name === 'lecteur-pire' ? 36000 : DURATION_S;
  return (
    <View style={styles.root} testID={`apercu-${name}`}>
      <Image source={{ uri: frame }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <SpatialNavigationRoot>
        <View style={StyleSheet.absoluteFill}>
          {variant.scrub ? (
            <ScrubOverlay
              targetTime={variant.currentTime}
              duration={duration}
              title={variant.title}
              subtitle={variant.subtitle}
              quality={variant.quality}
              chapters={CHAPTERS[name]}
            />
          ) : (
            <VideoOverlay
              visible
              paused={variant.paused}
              onPlayPause={noop}
              onExit={noop}
              currentTime={variant.currentTime}
              duration={duration}
              title={variant.title}
              subtitle={variant.subtitle}
              quality={variant.quality}
              chapters={CHAPTERS[name]}
              onTracks={noop}
              onNext={variant.next ? noop : undefined}
              nextTitle={variant.next ? 'Le témoin' : undefined}
            />
          )}
        </View>
      </SpatialNavigationRoot>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
});

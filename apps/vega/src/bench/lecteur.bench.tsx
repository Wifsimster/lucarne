import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, View} from 'react-native';
import {SpatialNavigationRoot} from 'react-tv-space-navigation';
import {colors} from '@lucarne/shared-ui';
import RemoteControlManager from '@lucarne/shared-ui/src/app/remote-control/RemoteControlManager';
import {SupportedKeys} from '@lucarne/shared-ui/src/app/remote-control/SupportedKeys';
import VideoOverlay from '@lucarne/shared-ui/src/components/player/VideoOverlay';
import ScrubOverlay from '@lucarne/shared-ui/src/components/player/ScrubOverlay';
import {logBench} from './log';

const NUIT = require('./assets/lecteur-nuit.jpg');
const CLAIR = require('./assets/lecteur-clair.jpg');

const VARIANT_MS = 12000;
const PRESS_AFTER_MS = 1500;
const DURATION_S = 6480;

interface Variant {
  id: string;
  frame: number;
  title: string;
  subtitle: string | null;
  currentTime: number;
  paused: boolean;
  tracks: boolean;
  next: boolean;
  scrub: boolean;
  downs: number;
}

const VARIANTS: readonly Variant[] = [
  {
    id: 'film-pause',
    frame: NUIT,
    title: 'Les Lumières de la ville basse',
    subtitle: null,
    currentTime: 2472,
    paused: true,
    tracks: true,
    next: false,
    scrub: false,
    downs: 0,
  },
  {
    id: 'episode-pistes',
    frame: NUIT,
    title: 'Le Bureau des affaires classées',
    subtitle: 'S2 · É4 · Une longue nuit au commissariat',
    currentTime: 1180,
    paused: false,
    tracks: true,
    next: true,
    scrub: false,
    downs: 1,
  },
  {
    id: 'clair',
    frame: CLAIR,
    title: 'Neige sur le col',
    subtitle: null,
    currentTime: 5210,
    paused: true,
    tracks: true,
    next: false,
    scrub: false,
    downs: 0,
  },
  {
    id: 'defilement',
    frame: NUIT,
    title: 'Les Lumières de la ville basse',
    subtitle: null,
    currentTime: 3320,
    paused: false,
    tracks: true,
    next: false,
    scrub: true,
    downs: 0,
  },
];

const noop = () => undefined;

export default function LecteurPreview() {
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
    logBench({scene: 'lecteur', variant: variant.id});
    if (variant.downs === 0) return undefined;
    const timer = setTimeout(() => {
      for (let i = 0; i < variant.downs; i += 1) {
        RemoteControlManager.emitKeyDown(SupportedKeys.Down);
      }
      logBench({scene: 'lecteur', variant: variant.id, downs: variant.downs});
    }, PRESS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [variant]);
  return (
    <View style={styles.root}>
      <Image source={variant.frame} style={styles.frame} resizeMode="cover" />
      <SpatialNavigationRoot key={variant.id}>
        <View style={styles.layer}>
          {variant.scrub ? (
            <ScrubOverlay
              targetTime={variant.currentTime}
              duration={DURATION_S}
              title={variant.title}
              subtitle={variant.subtitle}
            />
          ) : (
            <VideoOverlay
              visible
              paused={variant.paused}
              onPlayPause={noop}
              onExit={noop}
              currentTime={variant.currentTime}
              duration={DURATION_S}
              title={variant.title}
              subtitle={variant.subtitle}
              onTracks={variant.tracks ? noop : undefined}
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
  root: {flex: 1, backgroundColor: colors.bg},
  frame: {...StyleSheet.absoluteFillObject, width: '100%', height: '100%'},
  layer: {...StyleSheet.absoluteFillObject},
});

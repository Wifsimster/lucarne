import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { DefaultFocus, SpatialNavigationFocusableView, SpatialNavigationView } from 'react-tv-space-navigation';
import type { PlexChapter } from '@lucarne/plex';
import { useMotionPreference } from '../../accessibility/AccessibilityProvider';
import { copy } from '../../copy';
import { easing, layout, motion } from '../../theme';
import { NextIcon, PauseIcon, PlayIcon, SubtitlesIcon } from '../icons';
import LoadingIndicator from '../LoadingIndicator';
import { PlayerHeading, PlayerScrims, ProgressLine, chromeStyles } from './PlayerChrome';
import TransportButton, { StaticTransportButton, type TransportIcon } from './TransportButton';

const NATIVE_DRIVER = Platform.OS !== 'web';
const EXIT_ACTIONS = [{ name: 'escape', label: copy.player.exit }];

type ControlId = 'play' | 'tracks' | 'next';

export type PlayerFocusZone = 'bar' | 'row';

interface Control {
  id: ControlId;
  label: string;
  accessibilityLabel?: string;
  icon: TransportIcon;
  showLabel: boolean;
  onSelect: () => void;
  testID?: string;
}

interface VideoOverlayProps {
  visible: boolean;
  paused: boolean;
  onPlayPause: () => void;
  onExit: () => void;
  currentTime: number;
  duration: number;
  title?: string;
  subtitle?: string | null;
  quality?: string | null;
  isBuffering?: boolean;
  onTracks?: () => void;
  onNext?: () => void;
  nextTitle?: string;
  focusZoneRef?: React.MutableRefObject<PlayerFocusZone>;
  instant?: boolean;
  chapters?: readonly PlexChapter[];
}

export function overlayFadeMs(visible: boolean, reduced: boolean): number {
  if (reduced) return motion.reduced.crossfadeMs;
  return visible ? motion.player.fadeInMs : motion.player.fadeOutMs;
}

const icon =
  (Glyph: typeof PlayIcon): TransportIcon =>
  (color: string) => <Glyph size={layout.player.icon} color={color} />;

const PLAY_ICON = icon(PlayIcon);
const PAUSE_ICON = icon(PauseIcon);
const TRACKS_ICON = icon(SubtitlesIcon);
const NEXT_ICON = icon(NextIcon);

const VideoOverlay: React.FC<VideoOverlayProps> = React.memo(
  ({
    visible,
    paused,
    onPlayPause,
    onExit,
    currentTime,
    duration,
    title,
    subtitle,
    quality,
    isBuffering = false,
    onTracks,
    onNext,
    nextTitle,
    focusZoneRef,
    instant = false,
    chapters,
  }) => {
    const { reduced } = useMotionPreference();
    const opacity = useRef(new Animated.Value(0)).current;
    const [mounted, setMounted] = useState<boolean>(visible);
    const focusedRef = useRef<ControlId | null>(null);
    const ownZoneRef = useRef<PlayerFocusZone>('bar');
    const zoneRef = focusZoneRef ?? ownZoneRef;
    const fadeMs = instant ? 0 : overlayFadeMs(visible, reduced);

    useEffect(() => {
      zoneRef.current = 'bar';
      if (visible) {
        focusedRef.current = null;
        setMounted(true);
      }
      const timing = Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration: fadeMs,
        easing: easing(motion.player.easing),
        useNativeDriver: NATIVE_DRIVER,
      });
      timing.start();
      const unmount = visible ? null : setTimeout(() => setMounted(false), fadeMs);
      return () => {
        timing.stop();
        if (unmount !== null) clearTimeout(unmount);
      };
    }, [visible, opacity, fadeMs, zoneRef]);

    const onAccessibilityAction = useCallback(
      (event: AccessibilityActionEvent) => {
        if (event.nativeEvent.actionName === 'escape') onExit();
      },
      [onExit],
    );

    if (!mounted) return null;

    const controls: Control[] = [
      {
        id: 'play',
        label: paused ? copy.player.play : copy.player.pause,
        icon: paused ? PLAY_ICON : PAUSE_ICON,
        showLabel: false,
        onSelect: onPlayPause,
        testID: 'player-play',
      },
    ];
    if (onTracks) {
      controls.push({
        id: 'tracks',
        label: copy.player.tracks,
        icon: TRACKS_ICON,
        showLabel: true,
        onSelect: onTracks,
        testID: 'player-tracks',
      });
    }
    if (onNext) {
      controls.push({
        id: 'next',
        label: copy.player.skip.next,
        accessibilityLabel: nextTitle ? copy.player.skip.nextName(nextTitle) : undefined,
        icon: NEXT_ICON,
        showLabel: true,
        onSelect: onNext,
        testID: 'player-next',
      });
    }

    return (
      <Animated.View
        style={[styles.container, { opacity }]}
        pointerEvents={visible ? 'box-none' : 'none'}
        testID={visible ? 'video-overlay' : 'video-overlay-sortie'}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        accessibilityActions={EXIT_ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onAccessibilityEscape={onExit}>
        <PlayerScrims top={!!title} />
        {!!title && <PlayerHeading title={title} subtitle={subtitle} duration={duration} quality={quality} />}
        {isBuffering && <LoadingIndicator />}

        <View style={chromeStyles.bottom} testID="player-bottom">
          {visible ? (
            <SpatialNavigationView direction="vertical">
              <View style={chromeStyles.stack}>
                <DefaultFocus>
                  <SpatialNavigationFocusableView
                    onSelect={onPlayPause}
                    onFocus={() => {
                      zoneRef.current = 'bar';
                      focusedRef.current = null;
                    }}
                    viewProps={{ testID: 'player-bar-focus' }}>
                    {({ isFocused }) => (
                      <ProgressLine
                        currentTime={currentTime}
                        duration={duration}
                        thumb={isFocused}
                        chapters={chapters}
                      />
                    )}
                  </SpatialNavigationFocusableView>
                </DefaultFocus>
                <SpatialNavigationView direction="horizontal">
                  <View style={chromeStyles.controlRow} testID="player-controls">
                    {controls.map((control) => (
                      <TransportButton
                        key={control.id}
                        label={control.label}
                        accessibilityLabel={control.accessibilityLabel}
                        icon={control.icon}
                        showLabel={control.showLabel}
                        onSelect={control.onSelect}
                        onFocus={() => {
                          zoneRef.current = 'row';
                          focusedRef.current = control.id;
                        }}
                        testID={control.testID}
                      />
                    ))}
                  </View>
                </SpatialNavigationView>
              </View>
            </SpatialNavigationView>
          ) : (
            <View style={chromeStyles.stack}>
              <ProgressLine currentTime={currentTime} duration={duration} chapters={chapters} />
              <View style={chromeStyles.controlRow} testID="player-controls">
                {controls.map((control) => (
                  <StaticTransportButton
                    key={control.id}
                    label={control.label}
                    icon={control.icon}
                    showLabel={control.showLabel}
                    isFocused={control.id === focusedRef.current}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      </Animated.View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
});

export default VideoOverlay;

import React, { useRef, useState, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { useIsFocused } from '@react-navigation/native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  NO_SUBTITLE_ID,
  photoUrl,
  playbackTracks,
  reachesEnd,
  type PlexItem,
  type SelectStreamsRequest,
} from '@lucarne/plex';
import RemoteControlManager from '../app/remote-control/RemoteControlManager';
import { SupportedKeys } from '../app/remote-control/SupportedKeys';
import LoadingIndicator from '../components/LoadingIndicator';
import PlayerError from '../components/player/PlayerError';
import { endedEarly, INTERRUPTED_MESSAGE } from '../components/player/recovery';
import { createResumeGuard, type ResumeGuard } from '../components/player/resume';
import { SCRUB_COMMIT_MS } from '../components/player/scrub';
import SeekTransition from '../components/player/SeekTransition';
import SkipPrompt from '../components/player/SkipPrompt';
import { createSkipPrompt, SKIP_HIDDEN, type SkipView } from '../components/player/skipPrompt';
import VideoOverlay, { type PlayerFocusZone } from '../components/player/VideoOverlay';
import { rememberSeriesTracks } from '../plex/seriesTracks';
import { playedQuality, playerHeading } from '../components/player/heading';
import {
  audioIndexOf,
  changeKind,
  choiceOf,
  directChoiceOf,
  sideSubtitles,
  sideSubtitleTitle,
  type TrackChoice,
} from '../components/player/trackChange';
import SheetPresence from '../components/SheetPresence';
import TracksSheet from '../components/TracksSheet';
import { copy } from '../copy';
import { describeFailure, type PlaybackFailure } from '../components/player/failure';
import { HIDE_CONTROLS_MS, seekDelta } from '../components/player/seek';
import { VideoRef } from 'react-native-video';
import VideoPlayer from '../components/player/VideoPlayer';
import { useBackAction } from '../hooks/useBackAction';
import { preferences } from '../settings/preferences';
import { useNextEpisode } from '../hooks/useNextEpisode';
import { usePlayback } from '../hooks/usePlayback';
import { usePlayerTimeline } from '../hooks/usePlayerTimeline';
import { RootStackParamList } from '../navigation/types';
import { usePlex } from '../plex/PlexProvider';
import { colors } from '../theme';
import { playerLog } from '../utils/playerLog';

type PlayerScreenRouteProp = RouteProp<RootStackParamList, 'Player'>;
type PlayerScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Player'>;

const POSTER_WIDTH = 1280;
const POSTER_HEIGHT = 720;
const RESUME_TOLERANCE_S = 2;
const STREAM_REWIND_S = 5;

export default function PlayerScreen() {
  const route = useRoute<PlayerScreenRouteProp>();
  const navigation = useNavigation<PlayerScreenNavigationProp>();
  const { ratingKey, offsetMs } = route.params;
  const isFocused = useIsFocused();
  const playback = usePlayback(ratingKey, offsetMs);
  const ready = playback.status === 'ready' ? playback : null;
  const lastItemRef = useRef<PlexItem | null>(null);
  if (ready) lastItemRef.current = ready.item;
  const item = lastItemRef.current;
  const durationMs = item?.duration ?? 0;
  const streamed = ready !== null && ready.mode !== 'direct';
  const startS = ready ? ready.startMs / 1000 : 0;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const restartTimerRef = useRef<NodeJS.Timeout | null>(null);
  const timeline = usePlayerTimeline(ratingKey, durationMs);
  const [paused, setPaused] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);
  const [isVideoBuffering, setIsVideoBuffering] = useState<boolean>(false);
  const [playerFailure, setPlayerFailure] = useState<PlaybackFailure | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [skipView, setSkipView] = useState<SkipView>(SKIP_HIDDEN);
  const uiLive = controlsVisible || skipView.visible;
  const uiLiveRef = useRef(uiLive);
  uiLiveRef.current = uiLive;
  const shownSecondRef = useRef<number>(0);
  const videoRef = useRef<VideoRef>(null);
  const focusZoneRef = useRef<PlayerFocusZone>('bar');
  const hideControlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const startedRef = useRef<boolean>(false);
  const loadedRef = useRef<boolean>(false);
  const resumeGuardRef = useRef<ResumeGuard | null>(null);
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const commitTime = useCallback((seconds: number, force: boolean) => {
    const whole = Math.floor(seconds);
    if (!force && (!uiLiveRef.current || whole === shownSecondRef.current)) return;
    shownSecondRef.current = whole;
    setCurrentTime(seconds);
  }, []);

  useEffect(() => {
    if (uiLive) commitTime(currentTimeRef.current, true);
  }, [uiLive, commitTime]);

  const showControls = useCallback(() => {
    setControlsVisible(true);

    if (hideControlsTimeoutRef.current) {
      clearTimeout(hideControlsTimeoutRef.current);
    }
    hideControlsTimeoutRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, HIDE_CONTROLS_MS);
  }, []);

  const seek = useCallback(
    (time: number, quiet = false) => {
      const current = readyRef.current;
      if (!current || durationRef.current <= 0) return;
      if (time < 0) {
        time = 0;
      } else if (time > durationRef.current) {
        time = durationRef.current;
      }
      resumeGuardRef.current = null;
      if (current.mode !== 'direct') {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        const target = time;
        restartTimerRef.current = setTimeout(() => {
          restartTimerRef.current = null;
          playerLog('seek', { mode: current.mode, toS: Math.round(target) });
          current.restartAt(target * 1000);
        }, SCRUB_COMMIT_MS);
      } else {
        videoRef.current?.seek(time);
      }
      currentTimeRef.current = time;
      commitTime(time, true);
      if (!quiet) showControls();
    },
    [showControls, commitTime],
  );

  useLayoutEffect(() => {
    loadedRef.current = false;
    if (ready) currentTimeRef.current = ready.startMs / 1000;
    resumeGuardRef.current =
      ready && ready.mode === 'direct' && ready.startMs > 0 ? createResumeGuard(ready.startMs / 1000) : null;
    return () => {
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    };
  }, [ready]);

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);

  const leave = useCallback(() => {
    if (startedRef.current) timelineRef.current.sync('stopped', currentTimeRef.current * 1000);
    goBack();
  }, [goBack]);

  const nextEpisode = useNextEpisode(item);
  const nextEpisodeRef = useRef(nextEpisode);
  nextEpisodeRef.current = nextEpisode;
  const startNextRef = useRef<() => void>(() => undefined);
  const selectSkipRef = useRef<() => void>(() => undefined);
  const autoSkipRef = useRef(false);
  autoSkipRef.current = item?.type === 'episode';
  const skip = useMemo(
    () =>
      createSkipPrompt({
        onChange: setSkipView,
        onNext: () => startNextRef.current(),
        onSkip: () => selectSkipRef.current(),
        autoSkip: () => autoSkipRef.current && preferences().autoSkip,
        autoNext: () => preferences().autoNext,
      }),
    [],
  );
  useEffect(() => () => skip.dispose(), [skip]);

  const startNext = useCallback(() => {
    const next = nextEpisodeRef.current;
    if (!next) return;
    playerLog('skip', { kind: 'next' });
    navigation.replace('Player', { ratingKey: next.ratingKey, offsetMs: 0 });
  }, [navigation]);
  startNextRef.current = startNext;

  const markers = item?.markers;
  useEffect(() => {
    if (!startedRef.current) return;
    skip.sync(markers, currentTime * 1000, nextEpisode !== null);
  }, [skip, markers, currentTime, nextEpisode]);

  const selectSkip = useCallback(() => {
    const { marker, kind } = skip.view();
    if (!marker) return;
    if (kind === 'next' && nextEpisodeRef.current) {
      startNext();
      return;
    }
    const totalMs = durationRef.current * 1000 || durationMs;
    playerLog('skip', { kind: marker.type, toS: Math.round(marker.endMs / 1000) });
    if (reachesEnd(marker, totalMs)) {
      setPaused(true);
      timelineRef.current.sync('stopped', totalMs);
      goBack();
      return;
    }
    seek(marker.endMs / 1000, true);
  }, [skip, startNext, durationMs, goBack, seek]);
  selectSkipRef.current = selectSkip;

  useBackAction(() => skip.back(), isFocused);

  const { api } = usePlex();
  const tracks = playback.status === 'ready' ? playback.tracks : null;
  const applyTracks = playback.status === 'ready' ? playback.applyTracks : null;
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [choice, setChoice] = useState<TrackChoice | null>(null);
  const sheetShown = sheetOpen && tracks !== null && choice !== null;
  const sheetShownRef = useRef(sheetShown);
  sheetShownRef.current = sheetShown;
  const [audioTouched, setAudioTouched] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (tracks) setChoice((current) => current ?? (streamed ? choiceOf(tracks) : directChoiceOf(tracks)));
  }, [tracks, streamed]);

  const openTracks = useCallback(() => {
    skip.dismiss();
    setControlsVisible(false);
    setNotice(null);
    setSheetOpen(true);
  }, [skip]);
  const closeTracks = useCallback(() => setSheetOpen(false), []);

  const onPlaybackLost = useCallback(
    (code: number | null, message: string, reason: string) => {
      const current = readyRef.current;
      if (!current) return;
      const positionS = currentTimeRef.current;
      const positionMs = positionS * 1000;
      const resumable = current.mode !== 'direct' && loadedRef.current;
      if (resumable && current.recover(positionMs, reason, positionS - current.startMs / 1000)) return;
      if (current.fallback(positionMs, reason)) return;
      current.stop();
      closeTracks();
      setPlayerFailure({ kind: 'player', code, message });
    },
    [closeTracks],
  );

  const onPlayerError = useCallback(
    (code: number | null, message: string) => {
      playerLog('player-error', { mode: readyRef.current?.mode, code, message });
      onPlaybackLost(code, message, 'player-error');
    },
    [onPlaybackLost],
  );

  const onStreamCut = useCallback(() => {
    playerLog('ended-early', { mode: readyRef.current?.mode, positionS: Math.round(currentTimeRef.current) });
    onPlaybackLost(null, INTERRUPTED_MESSAGE, INTERRUPTED_MESSAGE);
  }, [onPlaybackLost]);

  const choose = useCallback(
    (next: TrackChoice) => {
      if (!tracks || !choice) return;
      const mode = readyRef.current?.mode ?? 'direct';
      const request = playbackTracks(tracks, next.audioId, next.subtitleId);
      const change = changeKind(mode, tracks, choice, next);
      if (change === 'none') return;
      const kind = change === 'audio' && readyRef.current?.needsServer(request) ? 'restart' : change;
      playerLog('tracks', {
        event: 'change',
        kind,
        mode,
        audioId: next.audioId,
        subtitleId: next.subtitleId,
      });
      if (kind === 'restart') {
        if (!applyTracks?.(request, currentTimeRef.current * 1000)) {
          setNotice(copy.tracks.failed);
          return;
        }
        closeTracks();
      } else {
        readyRef.current?.keepTracks(request);
      }
      setNotice(null);
      if (next.audioId !== choice.audioId) setAudioTouched(true);
      setChoice(next);
      rememberSeriesTracks(item, tracks, next);
      const saved: SelectStreamsRequest = { partId: tracks.partId };
      if (next.audioId !== choice.audioId && next.audioId !== null) saved.audioStreamID = next.audioId;
      if (next.subtitleId !== choice.subtitleId) saved.subtitleStreamID = next.subtitleId ?? NO_SUBTITLE_ID;
      void api?.selectStreams(saved).catch((error: unknown) => {
        playerLog('tracks', { event: 'save-failed', message: String(error) });
      });
    },
    [tracks, choice, applyTracks, api, item, closeTracks],
  );

  const subtitleSources = useMemo(
    () => (tracks && api && !streamed ? sideSubtitles(tracks, api.target.uri, api.target.token) : []),
    [tracks, api, streamed],
  );
  const subtitleSourcesRef = useRef<{ key: string; sources: typeof subtitleSources } | null>(null);
  const subtitleKey = subtitleSources.map((source) => source.uri).join('\n');
  if (subtitleSourcesRef.current?.key !== subtitleKey) {
    subtitleSourcesRef.current = { key: subtitleKey, sources: subtitleSources };
  }
  const stableSubtitleSources = subtitleSourcesRef.current.sources;
  const audioAt = tracks && choice ? audioIndexOf(tracks, choice.audioId) : -1;
  const audioForced = audioTouched || (Platform.OS === 'android' && (tracks?.audio.length ?? 0) > 1);
  const audioIndex = !streamed && (audioAt > 0 || (audioForced && audioAt === 0)) ? audioAt : null;
  const subtitleTitle =
    choice?.subtitleId != null && subtitleSources.some((source) => source.id === choice.subtitleId)
      ? sideSubtitleTitle(choice.subtitleId)
      : null;

  const togglePausePlay = useCallback(() => {
    setPaused((prev) => !prev);
    showControls();
  }, [showControls]);

  useEffect(() => {
    if (!startedRef.current) return;
    timelineRef.current.sync(paused ? 'paused' : 'playing', currentTimeRef.current * 1000);
  }, [paused]);

  useEffect(() => {
    const stop = () => {
      if (startedRef.current) timelineRef.current.sync('stopped', currentTimeRef.current * 1000);
    };
    const unsubscribe = navigation.addListener('beforeRemove', stop);
    return () => {
      unsubscribe();
      stop();
    };
  }, [navigation]);

  useEffect(() => {
    const handleKeyDown = (key: SupportedKeys) => {
      if (sheetShownRef.current) return;
      if (key === SupportedKeys.Up || key === SupportedKeys.Down) {
        skip.dismiss();
        showControls();
        return;
      }
      if (skip.key(key)) return;
      switch (key) {
        case SupportedKeys.Right:
        case SupportedKeys.FastForward:
        case SupportedKeys.Left:
        case SupportedKeys.Rewind:
          if (focusZoneRef.current === 'row' && (key === SupportedKeys.Right || key === SupportedKeys.Left)) {
            showControls();
            break;
          }
          seek(currentTimeRef.current + seekDelta(key, preferences().seekStepS));
          break;
        case SupportedKeys.PlayPause:
          togglePausePlay();
          break;
        default:
          showControls();
          break;
      }
    };

    const listener = RemoteControlManager.addKeydownListener(handleKeyDown);
    return () => {
      RemoteControlManager.removeKeydownListener(listener);
    };
  }, [seek, togglePausePlay, showControls, skip]);

  return (
    <>
      <SpatialNavigationRoot isActive={isFocused && !sheetShown}>
        <View style={playerStyles.container}>
          {playback.status === 'loading' && !playback.resume && <LoadingIndicator />}
          {playback.status === 'loading' && playback.resume && (
            <SeekTransition item={playback.resume.item} positionMs={playback.resume.positionMs} />
          )}
          {playback.status === 'failed' && <PlayerError {...describeFailure(playback.failure)} onBack={goBack} />}
          {playback.status === 'ready' && playerFailure !== null && (
            <PlayerError {...describeFailure(playerFailure)} onBack={leave} />
          )}
          {playback.status === 'ready' && playerFailure === null && (
            <>
              <VideoPlayer
                ref={videoRef}
                movie={playback.url}
                headerImage={
                  api && (item?.art ?? item?.thumb)
                    ? photoUrl(api.target, item?.art ?? item?.thumb ?? '', POSTER_WIDTH, POSTER_HEIGHT)
                    : ''
                }
                startPositionMs={streamed ? 0 : playback.startMs}
                paused={paused}
                controls={false}
                audioIndex={audioIndex}
                subtitles={stableSubtitleSources}
                subtitleTitle={subtitleTitle}
                onBuffer={setIsVideoBuffering}
                onProgress={(played) => {
                  if (restartTimerRef.current || played < 0) return;
                  const time = streamed ? startS + played : played;
                  if (streamed && loadedRef.current && time < currentTimeRef.current - STREAM_REWIND_S) {
                    onStreamCut();
                    return;
                  }
                  if (resumeGuardRef.current) {
                    const resumed = resumeGuardRef.current.check(time);
                    if (resumed === 'waiting') return;
                    resumeGuardRef.current = null;
                    if (resumed === 'ignored') {
                      playerLog('seek-ignored', {
                        mode: playback.mode,
                        toS: Math.round(startS),
                        atS: Math.round(time),
                      });
                      if (playback.fallback(startS * 1000, 'resume')) return;
                    }
                  }
                  currentTimeRef.current = time;
                  commitTime(time, false);
                  if (startedRef.current) {
                    skip.sync(markers, time * 1000, nextEpisodeRef.current !== null);
                    if (!paused) timelineRef.current.sync('playing', time * 1000);
                  }
                }}
                onLoad={(duration, loadedAt = 0) => {
                  durationRef.current = streamed && durationMs > 0 ? durationMs / 1000 : Math.max(0, duration);
                  if (!streamed && startS > 0 && Math.abs(loadedAt - startS) > RESUME_TOLERANCE_S) {
                    videoRef.current?.seek(startS);
                  }
                  if (!restartTimerRef.current) currentTimeRef.current = startS;
                  commitTime(currentTimeRef.current, true);
                  playerLog('start', { mode: playback.mode, startS: Math.round(startS) });
                  startedRef.current = true;
                  loadedRef.current = true;
                  skip.sync(markers, startS * 1000, nextEpisodeRef.current !== null);
                  timelineRef.current.sync(paused ? 'paused' : 'playing', startS * 1000);
                  showControls();
                }}
                onEnd={() => {
                  if (skip.runningCountdown() && nextEpisodeRef.current) {
                    startNext();
                    return;
                  }
                  if (streamed && endedEarly(currentTimeRef.current, durationRef.current)) {
                    onStreamCut();
                    return;
                  }
                  setPaused(true);
                  timelineRef.current.sync('stopped', durationRef.current * 1000);
                  goBack();
                }}
                onError={onPlayerError}
              />
              {(isVideoBuffering || !durationRef.current) && !controlsVisible && <LoadingIndicator />}

              {!!durationRef.current && (
                <VideoOverlay
                  visible={controlsVisible && !skipView.visible && !sheetShown}
                  focusZoneRef={focusZoneRef}
                  paused={paused}
                  onPlayPause={togglePausePlay}
                  onExit={leave}
                  currentTime={currentTime}
                  duration={durationRef.current}
                  {...(item ? playerHeading(item) : {})}
                  chapters={item?.chapters}
                  quality={playback.quality ?? (item?.media[0] ? playedQuality(item.media[0], undefined) : null)}
                  isBuffering={isVideoBuffering}
                  onTracks={tracks ? openTracks : undefined}
                  onNext={nextEpisode ? startNext : undefined}
                  nextTitle={nextEpisode?.title}
                />
              )}
              {!!durationRef.current && (
                <SkipPrompt
                  view={skipView}
                  positionMs={currentTime * 1000}
                  durationMs={durationRef.current * 1000}
                  next={nextEpisode}
                  onSelect={selectSkip}
                />
              )}
            </>
          )}
        </View>
      </SpatialNavigationRoot>
      <SheetPresence>
        {sheetShown && tracks && choice && (
          <TracksSheet
            tracks={tracks}
            audioId={choice.audioId}
            subtitleId={choice.subtitleId}
            onAudio={(id) => choose({ ...choice, audioId: id })}
            onSubtitle={(id) => choose({ ...choice, subtitleId: id })}
            onClose={closeTracks}
            restartHint
            notice={notice}
          />
        )}
      </SheetPresence>
    </>
  );
}

const playerStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});

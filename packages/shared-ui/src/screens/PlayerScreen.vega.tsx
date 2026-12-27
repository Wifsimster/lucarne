import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { useIsFocused, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { VideoPlayer as W3CVideoPlayer } from '@amazon-devices/react-native-w3cmedia';
import {
  NO_SUBTITLE_ID,
  playbackTracks,
  reachesEnd,
  QUALITY_STABLE_UP_S,
  shiftCues,
  subtitleUrl,
  type MediaFacts,
  type PlaybackMode,
  type PlaybackTracks,
  type PlexItem,
  type PlexTrack,
  type PlexTracks,
  type SelectStreamsRequest,
} from '@lucarne/plex';
import RemoteControlManager from '../app/remote-control/RemoteControlManager';
import { SupportedKeys } from '../app/remote-control/SupportedKeys';
import LoadingIndicator from '../components/LoadingIndicator';
import VideoOverlay, { type PlayerFocusZone } from '../components/player/VideoOverlay';
import { HIDE_CONTROLS_MS, seekDelta } from '../components/player/seek';
import { createScrubber, type ScrubDirection } from '../components/player/scrub';
import ScrubOverlay from '../components/player/ScrubOverlay';
import PlayerError from '../components/player/PlayerError';
import SeekTransition from '../components/player/SeekTransition';
import { rememberSeriesTracks } from '../plex/seriesTracks';
import { playerHeading } from '../components/player/heading';
import {
  createStallWatchdog,
  endedEarly,
  INTERRUPTED_MESSAGE,
  STALLED_MESSAGE,
  type StallWatchdog,
} from '../components/player/recovery';
import { createResumeGuard, type ResumeGuard } from '../components/player/resume';
import { underrunMonitorFor } from '../components/player/underruns';
import SkipPrompt from '../components/player/SkipPrompt';
import {
  createSkipPrompt,
  SKIP_HIDDEN,
  type SkipPrompt as SkipPromptController,
  type SkipView,
} from '../components/player/skipPrompt';
import SheetPresence from '../components/SheetPresence';
import TracksSheet from '../components/TracksSheet';
import { audioIndexOf, changeKind, choiceOf, withForcedBurn, type TrackChoice } from '../components/player/trackChange';
import VideoPlayer from '../components/player/VideoPlayer.vega';
import {
  createFirstFrameWatchdog,
  describeFailure,
  FIRST_FRAME_TIMEOUT_MS,
  type PlaybackFailure,
} from '../components/player/failure';
import { preferences } from '../settings/preferences';
import { useNextEpisode } from '../hooks/useNextEpisode';
import { usePlayback } from '../hooks/usePlayback';
import { usePlayerExit } from '../hooks/usePlayerExit';
import { usePlayerTimeline } from '../hooks/usePlayerTimeline';
import { usePlex } from '../plex/PlexProvider';
import { RootStackParamList } from '../navigation/types';
import { playerLog } from '../utils/playerLog';
import { loadSubtitleCues } from '../utils/subtitleCues';
import { trackLabel } from '../format';
import { useKeplerApp } from '../utils/keplerApp.kepler';
import { VideoHandler } from '../utils/VideoHandler.kepler';
import { colors } from '../theme';

type PlayerScreenRouteProp = RouteProp<RootStackParamList, 'Player'>;
type PlayerScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Player'>;

export const STREAM_SEEK_DELAY_MS = 700;
const STABLE_STEP_MAX_S = 2;
export const DIRECT_SEEK_VERIFY_MS = 4000;
export const DIRECT_SEEK_MIN_JUMP_S = 8;
export const DIRECT_SEEK_TOLERANCE_S = 3;

const seekHonoured = (position: number, check: { target: number; before: number; at: number }): boolean => {
  const drift = check.before + (Date.now() - check.at) / 1000;
  return (
    Math.abs(position - check.target) <= DIRECT_SEEK_TOLERANCE_S && Math.abs(position - drift) > DIRECT_SEEK_TOLERANCE_S
  );
};

interface ReadyPlayerProps {
  item: PlexItem;
  url: string;
  facts: MediaFacts;
  mode: PlaybackMode;
  quality: string | null;
  startMs: number;
  stop: () => void;
  restartAt: (positionMs: number) => void;
  fallback: (positionMs: number, reason: string) => boolean;
  recover: (positionMs: number, reason: string, playedS: number) => boolean;
  degrade: (positionMs: number, reason: string) => boolean;
  noteStable: (playedS: number) => void;
  tracks: PlexTracks | null;
  forcedBurn: Set<number>;
  applyTracks: (tracks: PlaybackTracks, positionMs: number) => boolean;
  choice: TrackChoice | null;
  sheetOpen: boolean;
  openTracks: () => void;
  registerApply: (apply: ((after: TrackChoice, before: TrackChoice) => boolean) | null) => void;
  registerExit: (exit: () => void) => void;
  skipActionRef: React.MutableRefObject<() => void>;
  skip: SkipPromptController;
  skipView: SkipView;
  nextEpisode: PlexItem | null;
  startNext: () => void;
  leave: () => void;
}

function ReadyPlayer({
  item,
  url,
  facts,
  mode,
  quality,
  startMs,
  stop,
  restartAt,
  fallback,
  recover,
  degrade,
  noteStable,
  tracks: sourceTracks,
  forcedBurn,
  applyTracks,
  choice,
  sheetOpen,
  openTracks,
  registerApply,
  registerExit,
  skipActionRef,
  skip,
  skipView,
  nextEpisode,
  startNext,
  leave,
}: ReadyPlayerProps) {
  const keplerApp = useKeplerApp();
  const { api } = usePlex();
  const [burnedIds, setBurnedIds] = useState<ReadonlySet<number>>(() => new Set(forcedBurn));
  const tracks = useMemo(
    () => (sourceTracks ? withForcedBurn(sourceTracks, burnedIds) : null),
    [sourceTracks, burnedIds],
  );
  const durationMs = item.duration ?? item.media[0]?.parts[0]?.duration ?? 0;
  const direct = mode === 'direct';
  const startSeconds = direct ? startMs / 1000 : 0;
  const baseSeconds = direct ? 0 : startMs / 1000;
  const timeline = usePlayerTimeline(item.ratingKey, durationMs);
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const [paused, setPaused] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);
  const [isVideoBuffering, setIsVideoBuffering] = useState<boolean>(true);
  const [isVideoInitialized, setIsVideoInitialized] = useState<boolean>(false);
  const [failure, setFailure] = useState<PlaybackFailure | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(direct ? startSeconds : baseSeconds);
  const uiLive = controlsVisible || skipView.visible;
  const uiLiveRef = useRef(uiLive);
  uiLiveRef.current = uiLive;
  const shownSecondRef = useRef<number>(Math.floor(direct ? startSeconds : baseSeconds));
  const [duration, setDuration] = useState<number>(0);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [captionsOn, setCaptionsOn] = useState<boolean>(false);
  const choiceRef = useRef(choice);
  choiceRef.current = choice;
  const sheetOpenRef = useRef(sheetOpen);
  sheetOpenRef.current = sheetOpen;
  const subtitleRunRef = useRef(0);
  const nextEpisodeRef = useRef(nextEpisode);
  nextEpisodeRef.current = nextEpisode;

  const videoRef = useRef<W3CVideoPlayer | null>(null);
  const surfaceHandleRef = useRef<string | null>(null);
  const captionViewHandleRef = useRef<string | null>(null);
  const hideControlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentTimeRef = useRef<number>(direct ? startSeconds : baseSeconds);
  const seekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerPositionRef = useRef<number>(direct ? startSeconds : baseSeconds);
  const verifyRef = useRef<{ target: number; before: number; at: number } | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const resumeGuardRef = useRef<ResumeGuard | null>(startSeconds > 0 ? createResumeGuard(startSeconds) : null);
  const handoffRef = useRef<boolean>(false);
  const bufferingSinceRef = useRef<number | null>(null);
  const bufferingPausedAtRef = useRef<number | null>(null);
  const bufferingPausedMsRef = useRef<number>(0);
  const playedRef = useRef<number>(0);
  const [underrun] = useState(() => underrunMonitorFor(item.ratingKey, mode));
  const stableRef = useRef<number>(0);
  const stableNotedRef = useRef<boolean>(false);
  const firstFrameMsRef = useRef<number | null>(null);
  const durationRef = useRef<number>(0);
  const videoHandlerRef = useRef<VideoHandler | null>(null);
  const startedRef = useRef<boolean>(false);
  const exitedRef = useRef<boolean>(false);
  const watchdogRef = useRef(createFirstFrameWatchdog(() => undefined));
  const stallRef = useRef<StallWatchdog>(createStallWatchdog(() => undefined));
  const scrubberRef = useRef<ReturnType<typeof createScrubber> | null>(null);
  const focusZoneRef = useRef<PlayerFocusZone>('bar');

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimeoutRef.current) clearTimeout(hideControlsTimeoutRef.current);
    hideControlsTimeoutRef.current = setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_MS);
  }, []);

  const releasePlayer = useCallback(() => {
    watchdogRef.current.clear();
    stallRef.current.clear();
    if (hideControlsTimeoutRef.current) clearTimeout(hideControlsTimeoutRef.current);
    if (seekTimerRef.current) clearTimeout(seekTimerRef.current);
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
    scrubberRef.current?.cancel();
    try {
      if (surfaceHandleRef.current && videoRef.current) videoRef.current.clearSurfaceHandle(surfaceHandleRef.current);
      if (captionViewHandleRef.current && videoRef.current) {
        videoRef.current.clearCaptionViewHandle(captionViewHandleRef.current);
      }
    } catch {}
    const released = videoHandlerRef.current?.release();
    videoRef.current = null;
    return released;
  }, []);

  const exit = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    const handoff = handoffRef.current;
    if (startedRef.current && !handoff) timelineRef.current.sync('stopped', currentTimeRef.current * 1000);
    const released = releasePlayer();
    stop();
    if (handoff) return;
    playerLog('exit', {
      mode,
      positionS: Math.round(currentTimeRef.current),
      released: released ?? null,
      started: startedRef.current,
      firstFrameMs: firstFrameMsRef.current,
    });
  }, [releasePlayer, stop, mode]);

  useEffect(() => {
    registerExit(exit);
  }, [registerExit, exit]);

  const fail = useCallback(
    (reason: PlaybackFailure) => {
      if (exitedRef.current || handoffRef.current) return;
      watchdogRef.current.clear();
      stallRef.current.clear();
      handoffRef.current = true;
      const positionMs = currentTimeRef.current * 1000;
      const slow = reason.kind === 'device' && reason.message === STALLED_MESSAGE;
      if (startedRef.current && slow && degrade(positionMs, reason.message)) return;
      if (startedRef.current && recover(positionMs, reason.kind, playedRef.current)) return;
      if (fallback(positionMs, reason.kind)) return;
      handoffRef.current = false;
      releasePlayer();
      stop();
      if (startedRef.current) timelineRef.current.sync('stopped', currentTimeRef.current * 1000);
      setFailure(reason);
    },
    [releasePlayer, fallback, recover, degrade, stop],
  );

  const syncSkip = useCallback(
    (seconds: number) => skip.sync(item.markers, seconds * 1000, nextEpisodeRef.current !== null),
    [skip, item.markers],
  );
  const syncSkipRef = useRef(syncSkip);
  syncSkipRef.current = syncSkip;

  const commitTime = useCallback((seconds: number, force: boolean) => {
    const whole = Math.floor(seconds);
    if (!force && (!uiLiveRef.current || whole === shownSecondRef.current)) return;
    shownSecondRef.current = whole;
    setCurrentTime(seconds);
  }, []);

  useEffect(() => {
    if (uiLive) commitTime(currentTimeRef.current, true);
  }, [uiLive, commitTime]);

  const seek = useCallback(
    (time: number, delayMs: number = STREAM_SEEK_DELAY_MS) => {
      if (videoHandlerRef.current && durationRef.current) {
        try {
          const clampedTime = Math.max(0, Math.min(time, durationRef.current));
          const before = playerPositionRef.current;
          resumeGuardRef.current = null;
          if (direct) videoHandlerRef.current.seek(clampedTime);
          commitTime(clampedTime, true);
          syncSkip(clampedTime);
          showControls();
          if (direct) {
            currentTimeRef.current = clampedTime;
            playerLog('seek', { mode, toS: Math.round(clampedTime) });
            if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
            verifyTimerRef.current = null;
            verifyRef.current = null;
            if (Math.abs(clampedTime - before) >= DIRECT_SEEK_MIN_JUMP_S) {
              verifyRef.current = { target: clampedTime, before, at: Date.now() };
              verifyTimerRef.current = setTimeout(() => {
                verifyTimerRef.current = null;
                const check = verifyRef.current;
                verifyRef.current = null;
                if (exitedRef.current) return;
                const position = playerPositionRef.current;
                if (check && seekHonoured(position, check)) return;
                playerLog('seek-ignored', { mode, toS: Math.round(clampedTime), atS: Math.round(position) });
                handoffRef.current = true;
                if (!fallbackRef.current(clampedTime * 1000, 'seek')) handoffRef.current = false;
              }, DIRECT_SEEK_VERIFY_MS);
            }
          } else {
            pendingSeekRef.current = clampedTime;
            if (seekTimerRef.current) clearTimeout(seekTimerRef.current);
            const restartNow = () => {
              seekTimerRef.current = null;
              const target = pendingSeekRef.current ?? currentTimeRef.current;
              currentTimeRef.current = target;
              playerLog('seek', { mode, toS: Math.round(target) });
              handoffRef.current = true;
              restartAt(target * 1000);
            };
            if (delayMs <= 0) restartNow();
            else seekTimerRef.current = setTimeout(restartNow, delayMs);
          }
        } catch {}
      }
    },
    [showControls, direct, restartAt, mode, commitTime, syncSkip],
  );

  const failRef = useRef(fail);
  failRef.current = fail;

  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  const degradeRef = useRef(degrade);
  degradeRef.current = degrade;
  const noteStableRef = useRef(noteStable);
  noteStableRef.current = noteStable;

  const seekRef = useRef(seek);
  seekRef.current = seek;

  const scrubber = useMemo(
    () =>
      createScrubber({
        getBaseS: () => pendingSeekRef.current ?? currentTimeRef.current,
        getDurationS: () => durationRef.current,
        onChange: setScrubTime,
        onCommit: (target) => seekRef.current(target, 0),
        tapStepS: () => preferences().seekStepS,
      }),
    [],
  );
  scrubberRef.current = scrubber;

  useEffect(() => () => scrubber.cancel(), [scrubber]);

  useEffect(() => {
    syncSkip(currentTimeRef.current);
  }, [syncSkip, nextEpisode]);

  const selectSkip = useCallback(() => {
    const { marker, kind } = skip.view();
    if (!marker) return;
    if (kind === 'next' && nextEpisodeRef.current) {
      startNext();
      return;
    }
    const totalMs = durationRef.current * 1000 || durationMs;
    playerLog('skip', { mode, kind: marker.type, toS: Math.round(marker.endMs / 1000) });
    if (reachesEnd(marker, totalMs)) {
      timelineRef.current.sync('stopped', totalMs);
      leave();
      return;
    }
    scrubberRef.current?.cancel();
    seekRef.current(marker.endMs / 1000, 0);
  }, [skip, startNext, mode, leave, durationMs]);
  skipActionRef.current = selectSkip;

  const restartWithTracks = useCallback(
    (next: PlaybackTracks): boolean => {
      handoffRef.current = true;
      const position = (pendingSeekRef.current ?? currentTimeRef.current) * 1000;
      const ok = applyTracks(next, position);
      if (!ok) handoffRef.current = false;
      return ok;
    },
    [applyTracks],
  );

  const burnInstead = useCallback(
    (track: PlexTrack, reason: string) => {
      if (!sourceTracks || forcedBurn.has(track.id) || handoffRef.current) return;
      playerLog('subtitle-fallback', { reason, subtitleId: track.id, mode });
      forcedBurn.add(track.id);
      setBurnedIds(new Set(forcedBurn));
      const audioId = choiceRef.current?.audioId ?? sourceTracks.audioId;
      const ok = restartWithTracks(playbackTracks(withForcedBurn(sourceTracks, forcedBurn), audioId, track.id));
      if (!ok) {
        forcedBurn.delete(track.id);
        setBurnedIds(new Set(forcedBurn));
      }
    },
    [sourceTracks, forcedBurn, mode, restartWithTracks],
  );

  const showTextSubtitle = useCallback(
    (subtitleId: number | null) => {
      subtitleRunRef.current += 1;
      const run = subtitleRunRef.current;
      const handler = videoHandlerRef.current;
      if (!handler) return;
      const track = subtitleId === null ? undefined : tracks?.subtitles.find((t) => t.id === subtitleId);
      if (!track || track.delivery !== 'text' || !api) {
        handler.hideSubtitles();
        setCaptionsOn(false);
        return;
      }
      const url = subtitleUrl(api.target.uri, track, api.target.token);
      if (!url) {
        burnInstead(track, 'no-url');
        return;
      }
      loadSubtitleCues(url)
        .then((cues) => {
          if (exitedRef.current || subtitleRunRef.current !== run) return;
          const shown = shiftCues(cues, direct ? 0 : startMs);
          const ok = handler.showSubtitles(shown, trackLabel(track), track.languageCode ?? '');
          setCaptionsOn(ok);
          playerLog('tracks', { event: 'subtitle', kind: 'text', ok, cues: shown.length, mode });
          if (shown.length === 0) burnInstead(track, 'no-cues');
        })
        .catch((error: unknown) => {
          if (exitedRef.current || subtitleRunRef.current !== run) return;
          playerLog('tracks', { event: 'subtitle', kind: 'text', ok: false, message: String(error), mode });
          burnInstead(track, 'load-failed');
        });
    },
    [api, tracks, direct, startMs, mode, burnInstead],
  );

  const switchAudio = useCallback(
    (after: TrackChoice): boolean => {
      if (!tracks) return false;
      const index = audioIndexOf(tracks, after.audioId);
      const handler = videoHandlerRef.current;
      const ok = direct && handler !== null && index >= 0 && handler.setAudioTrack(index);
      playerLog('tracks', {
        event: 'audio',
        ok,
        index,
        listed: handler?.audioTrackCount() ?? 0,
        mode,
      });
      if (ok) return true;
      return restartWithTracks({
        ...playbackTracks(tracks, after.audioId, after.subtitleId),
        serverAudio: true,
      });
    },
    [tracks, direct, mode, restartWithTracks],
  );

  const applyChoice = useCallback(
    (after: TrackChoice, before: TrackChoice): boolean => {
      if (!tracks) return false;
      const kind = changeKind(mode, tracks, before, after);
      playerLog('tracks', { event: 'change', kind, mode, audioId: after.audioId, subtitleId: after.subtitleId });
      let ok = true;
      if (kind === 'restart') ok = restartWithTracks(playbackTracks(tracks, after.audioId, after.subtitleId));
      else if (kind === 'audio') ok = switchAudio(after);
      else if (kind === 'subtitle-off' || kind === 'subtitle-text') showTextSubtitle(after.subtitleId);
      if (ok && kind !== 'none') {
        rememberSeriesTracks(item, tracks, after);
        const request: SelectStreamsRequest = { partId: tracks.partId };
        if (after.audioId !== before.audioId && after.audioId !== null) request.audioStreamID = after.audioId;
        if (after.subtitleId !== before.subtitleId) request.subtitleStreamID = after.subtitleId ?? NO_SUBTITLE_ID;
        void api?.selectStreams(request).catch((error: unknown) => {
          playerLog('tracks', { event: 'save-failed', message: String(error) });
        });
      }
      return ok;
    },
    [tracks, mode, restartWithTracks, switchAudio, showTextSubtitle, api, item],
  );

  useEffect(() => {
    registerApply(applyChoice);
    return () => registerApply(null);
  }, [registerApply, applyChoice]);

  const applyInitialTracks = useCallback(() => {
    const picked = choiceRef.current;
    if (!tracks || !picked) return;
    const index = audioIndexOf(tracks, picked.audioId);
    if (direct && index > 0) switchAudio(picked);
    showTextSubtitle(picked.subtitleId);
  }, [tracks, direct, switchAudio, showTextSubtitle]);
  const applyInitialRef = useRef(applyInitialTracks);
  applyInitialRef.current = applyInitialTracks;

  const openTracksSheet = useCallback(() => {
    skip.dismiss();
    setControlsVisible(false);
    openTracks();
  }, [skip, openTracks]);

  const togglePausePlay = useCallback(() => {
    if (!videoHandlerRef.current) return;
    try {
      if (videoHandlerRef.current.isPaused()) videoHandlerRef.current.play();
      else videoHandlerRef.current.pause();
      showControls();
    } catch {}
  }, [showControls]);

  useEffect(() => {
    const startedAt = Date.now();
    const watchdog = createFirstFrameWatchdog(() => {
      const stage = videoHandlerRef.current?.stage ?? 'initialisation';
      playerLog('timeout', { stage, afterMs: FIRST_FRAME_TIMEOUT_MS });
      fail({ kind: 'timeout', stage });
    });
    watchdogRef.current = watchdog;
    stallRef.current = createStallWatchdog(() => {
      playerLog('stall', {
        mode,
        positionS: Math.round(currentTimeRef.current),
        bufferedS: Math.round(videoHandlerRef.current?.bufferedAheadSeconds?.() ?? 0),
      });
      failRef.current({ kind: 'device', code: null, message: STALLED_MESSAGE });
    });
    const handler = new VideoHandler(videoRef, url, {
      onMetadata: (seconds) => {
        const total = direct || durationMs <= 0 ? seconds : durationMs / 1000;
        durationRef.current = total;
        setDuration(total);
        setIsVideoInitialized(true);
        playerLog('metadata', {
          mode,
          durationS: Math.round(total),
          playerDurationS: Math.round(seconds),
          afterMs: Date.now() - startedAt,
        });
      },
      onTime: (seconds) => {
        if (pendingSeekRef.current !== null) return;
        const position = baseSeconds + seconds;
        playerPositionRef.current = position;
        if (verifyRef.current && verifyTimerRef.current && seekHonoured(position, verifyRef.current)) {
          clearTimeout(verifyTimerRef.current);
          verifyTimerRef.current = null;
          verifyRef.current = null;
        }
        if (resumeGuardRef.current) {
          if (handoffRef.current) return;
          const resumed = resumeGuardRef.current.check(position);
          if (resumed === 'waiting') return;
          if (resumed === 'ignored') {
            playerLog('seek-ignored', { mode, toS: Math.round(startSeconds), atS: Math.round(position) });
            handoffRef.current = true;
            if (fallbackRef.current(startSeconds * 1000, 'resume')) return;
            handoffRef.current = false;
          }
          resumeGuardRef.current = null;
        }
        const step = position - currentTimeRef.current;
        if (startedRef.current && step > 0 && step <= 2) playedRef.current += step;
        if (startedRef.current && step > 0 && step <= STABLE_STEP_MAX_S) {
          stableRef.current += step;
          if (!stableNotedRef.current && stableRef.current >= QUALITY_STABLE_UP_S) {
            stableNotedRef.current = true;
            noteStableRef.current(stableRef.current);
          }
        }
        currentTimeRef.current = position;
        commitTime(position, false);
        syncSkipRef.current(position);
        if (startedRef.current && !handler.isPaused()) timelineRef.current.sync('playing', position * 1000);
      },
      onUnderrun: () => {
        if (!startedRef.current || handoffRef.current || pendingSeekRef.current !== null || handler.isPaused()) return;
        stableRef.current = 0;
        stableNotedRef.current = false;
        if (!underrun.note(Date.now())) return;
        playerLog('underruns', {
          mode,
          positionS: Math.round(currentTimeRef.current),
          bufferedS: Math.round(handler.bufferedAheadSeconds?.() ?? 0),
        });
        handoffRef.current = true;
        if (!degradeRef.current(currentTimeRef.current * 1000, 'underruns')) handoffRef.current = false;
      },
      onBuffering: (buffering) => {
        setIsVideoBuffering(buffering);
        if (buffering) {
          bufferingSinceRef.current = startedRef.current && pendingSeekRef.current === null ? Date.now() : null;
          bufferingPausedMsRef.current = 0;
          bufferingPausedAtRef.current = handler.isPaused() ? Date.now() : null;
        } else {
          const since = bufferingSinceRef.current;
          const now = Date.now();
          const pausedMs =
            bufferingPausedMsRef.current +
            (bufferingPausedAtRef.current === null ? 0 : now - bufferingPausedAtRef.current);
          bufferingSinceRef.current = null;
          bufferingPausedAtRef.current = null;
          bufferingPausedMsRef.current = 0;
          if (
            since !== null &&
            startedRef.current &&
            !handoffRef.current &&
            pendingSeekRef.current === null &&
            !handler.isPaused() &&
            now - since - pausedMs > 0 &&
            underrun.noteBuffering(now - since - pausedMs, now)
          ) {
            playerLog('underruns', { mode, positionS: Math.round(currentTimeRef.current), cumulative: true });
            handoffRef.current = true;
            if (!degradeRef.current(currentTimeRef.current * 1000, 'underruns')) handoffRef.current = false;
          }
        }
        if (buffering && startedRef.current && pendingSeekRef.current === null) stallRef.current.arm();
        else stallRef.current.clear();
      },
      onPlayingChange: (playing) => {
        setPaused(!playing);
        if (bufferingSinceRef.current !== null) {
          if (!playing && bufferingPausedAtRef.current === null) bufferingPausedAtRef.current = Date.now();
          if (playing && bufferingPausedAtRef.current !== null) {
            bufferingPausedMsRef.current += Date.now() - bufferingPausedAtRef.current;
            bufferingPausedAtRef.current = null;
          }
        }
        if (!playing) stallRef.current.clear();
        if (startedRef.current) {
          timelineRef.current.sync(playing ? 'playing' : 'paused', currentTimeRef.current * 1000);
        }
      },
      onFirstFrame: () => {
        startedRef.current = true;
        watchdog.clear();
        setIsVideoBuffering(false);
        timelineRef.current.sync('playing', currentTimeRef.current * 1000);
        firstFrameMsRef.current = Date.now() - startedAt;
        playerLog('first-frame', { mode, afterMs: firstFrameMsRef.current, startS: startSeconds || baseSeconds });
        applyInitialRef.current();
      },
      onEnded: () => {
        if (skip.runningCountdown() && nextEpisodeRef.current) {
          startNext();
          return;
        }
        if (endedEarly(currentTimeRef.current, durationRef.current)) {
          playerLog('ended-early', {
            mode,
            positionS: Math.round(currentTimeRef.current),
            durationS: Math.round(durationRef.current),
          });
          failRef.current({ kind: 'device', code: null, message: INTERRUPTED_MESSAGE });
          return;
        }
        timelineRef.current.sync('stopped', (durationRef.current || currentTimeRef.current) * 1000);
        playerLog('ended', {});
        leave();
      },
      onError: (error) => {
        playerLog('player-error', { code: error.code, message: error.message, stage: handler.stage });
        fail({ kind: 'device', code: error.code, message: error.message });
      },
    });
    videoHandlerRef.current = handler;
    watchdog.arm();
    playerLog('start', { mode, facts, startS: startSeconds || baseSeconds });
    void handler.preBufferVideo(keplerApp.componentInstance());
    return () => {
      watchdog.clear();
      exit();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    if (isVideoInitialized && duration > 0) showControls();
  }, [isVideoInitialized, duration, showControls]);

  useEffect(() => {
    const scrubDirection = (key: SupportedKeys): ScrubDirection | null => {
      const delta = seekDelta(key);
      if (delta === 0) return null;
      return delta > 0 ? 1 : -1;
    };
    const handleKeyDown = (key: SupportedKeys) => {
      if (sheetOpenRef.current) return;
      try {
        if (key === SupportedKeys.Up || key === SupportedKeys.Down) {
          skip.dismiss();
          showControls();
          return;
        }
        if (skip.key(key)) return;
        const direction = scrubDirection(key);
        if (direction !== null) {
          if (focusZoneRef.current === 'row' && (key === SupportedKeys.Left || key === SupportedKeys.Right)) {
            showControls();
            return;
          }
          if (videoHandlerRef.current && durationRef.current) scrubber.press(direction);
          return;
        }
        switch (key) {
          case SupportedKeys.PlayPause:
            togglePausePlay();
            break;
          case SupportedKeys.Back:
            scrubber.cancel();
            break;
          default:
            showControls();
            break;
        }
      } catch {}
    };
    const handleKeyUp = (key: SupportedKeys) => {
      if (sheetOpenRef.current) return;
      scrubber.noteKeyUp();
      const direction = scrubDirection(key);
      if (direction !== null) scrubber.release(direction);
    };
    const listener = RemoteControlManager.addKeydownListener(handleKeyDown);
    const upListener = RemoteControlManager.addKeyupListener(handleKeyUp);
    return () => {
      RemoteControlManager.removeKeydownListener(listener);
      RemoteControlManager.removeKeyupListener(upListener);
    };
  }, [scrubber, skip, togglePausePlay, showControls]);

  const onSurfaceViewCreated = useCallback(
    (surfaceHandle: string) => {
      surfaceHandleRef.current = surfaceHandle;
      const handler = videoHandlerRef.current;
      if (videoRef.current && handler) {
        videoRef.current.setSurfaceHandle(surfaceHandle);
        handler.stage = 'première image';
        const resumeAt = direct ? currentTimeRef.current : startSeconds;
        if (resumeAt > 0) handler.seek(resumeAt);
        handler.play();
        setPaused(false);
      }
    },
    [startSeconds, direct],
  );

  const onSurfaceViewDestroyed = useCallback((surfaceHandle: string) => {
    if (videoRef.current) videoRef.current.clearSurfaceHandle(surfaceHandle);
    surfaceHandleRef.current = null;
  }, []);

  const onCaptionViewCreated = useCallback((captionHandle: string) => {
    captionViewHandleRef.current = captionHandle;
    if (videoRef.current) videoRef.current.setCaptionViewHandle(captionHandle);
  }, []);

  const onCaptionViewDestroyed = useCallback((captionHandle: string) => {
    if (videoRef.current) videoRef.current.clearCaptionViewHandle(captionHandle);
    captionViewHandleRef.current = null;
  }, []);

  if (failure) {
    const view = describeFailure(failure);
    return <PlayerError title={view.title} lines={view.lines} onBack={leave} />;
  }

  return (
    <>
      <VideoPlayer
        movie={url}
        headerImage=""
        showCaptions={captionsOn}
        onSurfaceViewCreated={onSurfaceViewCreated}
        onSurfaceViewDestroyed={onSurfaceViewDestroyed}
        onCaptionViewCreated={onCaptionViewCreated}
        onCaptionViewDestroyed={onCaptionViewDestroyed}
        isVideoInitialized={isVideoInitialized}
      />
      {isVideoBuffering && !controlsVisible && <LoadingIndicator />}
      {scrubTime !== null && (
        <ScrubOverlay
          targetTime={scrubTime}
          duration={duration}
          {...playerHeading(item)}
          quality={quality}
          chapters={item.chapters}
        />
      )}
      {duration > 0 && (
        <VideoOverlay
          visible={controlsVisible && scrubTime === null && !skipView.visible && !sheetOpen}
          instant={scrubTime !== null}
          focusZoneRef={focusZoneRef}
          paused={paused}
          onPlayPause={togglePausePlay}
          onExit={leave}
          currentTime={currentTime}
          duration={duration}
          {...playerHeading(item)}
          chapters={item.chapters}
          quality={quality}
          isBuffering={isVideoBuffering}
          onTracks={tracks ? openTracksSheet : undefined}
          onNext={nextEpisode ? startNext : undefined}
          nextTitle={nextEpisode?.title}
        />
      )}
      {duration > 0 && (
        <SkipPrompt
          view={skipView}
          positionMs={currentTime * 1000}
          durationMs={duration * 1000}
          next={nextEpisode}
          onSelect={selectSkip}
        />
      )}
    </>
  );
}

export default function PlayerScreen() {
  const route = useRoute<PlayerScreenRouteProp>();
  const navigation = useNavigation<PlayerScreenNavigationProp>();
  const { ratingKey, offsetMs } = route.params;
  const isFocused = useIsFocused();
  const keplerApp = useKeplerApp();
  const playback = usePlayback(ratingKey, offsetMs);
  const exitRef = useRef<() => void>(() => undefined);
  const registerExit = useCallback((exit: () => void) => {
    exitRef.current = exit;
  }, []);
  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);
  const [skipView, setSkipView] = useState<SkipView>(SKIP_HIDDEN);
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [choice, setChoice] = useState<TrackChoice | null>(null);
  const choiceRef = useRef<TrackChoice | null>(null);
  choiceRef.current = choice;
  const forcedBurnRef = useRef<Set<number>>(new Set());
  const applyRef = useRef<((after: TrackChoice, before: TrackChoice) => boolean) | null>(null);
  const registerApply = useCallback((apply: ((after: TrackChoice, before: TrackChoice) => boolean) | null) => {
    applyRef.current = apply;
  }, []);
  const readyTracks = playback.status === 'ready' ? playback.tracks : null;
  const [sheetTracks, setSheetTracks] = useState<PlexTracks | null>(null);
  useEffect(() => {
    if (!readyTracks) return;
    setSheetTracks(readyTracks);
    if (choiceRef.current === null) setChoice(choiceOf(readyTracks));
  }, [readyTracks]);
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const openSheet = useCallback(() => setSheetOpen(true), []);
  const choose = useCallback((next: TrackChoice) => {
    const before = choiceRef.current;
    if (!before) return;
    choiceRef.current = next;
    setChoice(next);
    const ok = applyRef.current ? applyRef.current(next, before) : false;
    if (!ok) {
      choiceRef.current = before;
      setChoice(before);
    }
  }, []);
  const readyItem = playback.status === 'ready' ? playback.item : null;
  const nextEpisode = useNextEpisode(readyItem);
  const nextEpisodeRef = useRef(nextEpisode);
  nextEpisodeRef.current = nextEpisode;
  const startNextRef = useRef<() => void>(() => undefined);
  const selectSkipRef = useRef<() => void>(() => undefined);
  const autoSkipRef = useRef(false);
  autoSkipRef.current = readyItem?.type === 'episode';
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
    exitRef.current();
    navigation.replace('Player', { ratingKey: next.ratingKey, offsetMs: 0 });
  }, [navigation]);
  startNextRef.current = startNext;
  const leave = usePlayerExit(
    () => exitRef.current(),
    goBack,
    true,
    () => skip.back(),
  );

  useEffect(() => {
    const subscription = keplerApp.onBackground((state) => {
      playerLog('background', { state });
      leave();
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leave]);

  return (
    <>
      <SpatialNavigationRoot isActive={isFocused && !sheetOpen}>
        <View style={styles.container}>
          {playback.status === 'loading' && !playback.resume && <LoadingIndicator />}
          {playback.status === 'loading' && playback.resume && (
            <SeekTransition item={playback.resume.item} positionMs={playback.resume.positionMs} />
          )}
          {playback.status === 'failed' && (
            <PlayerError
              title={describeFailure(playback.failure).title}
              lines={describeFailure(playback.failure).lines}
              onBack={leave}
            />
          )}
          {playback.status === 'ready' && (
            <ReadyPlayer
              item={playback.item}
              url={playback.url}
              facts={playback.facts}
              mode={playback.mode}
              quality={playback.quality}
              startMs={playback.startMs}
              stop={playback.stop}
              restartAt={playback.restartAt}
              fallback={playback.fallback}
              recover={playback.recover}
              degrade={playback.degrade}
              noteStable={playback.noteStable}
              tracks={playback.tracks}
              forcedBurn={forcedBurnRef.current}
              applyTracks={playback.applyTracks}
              choice={choice}
              sheetOpen={sheetOpen}
              openTracks={openSheet}
              registerApply={registerApply}
              registerExit={registerExit}
              skipActionRef={selectSkipRef}
              skip={skip}
              skipView={skipView}
              nextEpisode={nextEpisode}
              startNext={startNext}
              leave={leave}
            />
          )}
        </View>
      </SpatialNavigationRoot>
      <SheetPresence>
        {sheetOpen && sheetTracks && choice && (
          <TracksSheet
            tracks={sheetTracks}
            audioId={choice.audioId}
            subtitleId={choice.subtitleId}
            onAudio={(id) => choose({ ...choice, audioId: id })}
            onSubtitle={(id) => choose({ ...choice, subtitleId: id })}
            onClose={closeSheet}
            restartHint
          />
        )}
      </SheetPresence>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});

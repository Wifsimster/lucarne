import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  createQualityController,
  generateClientId,
  MAX_DIRECT_BITRATE_KBPS,
  STREAM_PING_INTERVAL_MS,
  parseTracks,
  planPlayback,
  playbackTracks,
  RELAY_MAX_KBPS,
  resumeStartMs,
  type MediaFacts,
  type PlaybackCaps,
  type PlaybackDecision,
  type PlaybackMode,
  type PlaybackPlan,
  type PlaybackTracks,
  type PlexItem,
  type PlexTracks,
  type SelectStreamsRequest,
  NO_SUBTITLE_ID,
  type QualityController,
  type QualityStep,
} from '@lucarne/plex';
import { playedQuality } from '../components/player/heading';
import type { PlaybackFailure } from '../components/player/failure';
import { createRecoveryBudget } from '../components/player/recovery';
import { burnTextSubtitles, initialPlaybackTracks } from '../components/player/trackChange';
import { resetUnderrunMonitors } from '../components/player/underruns';
import { setPlaybackActive } from '../plex/playbackActivity';
import { usePlex } from '../plex/PlexProvider';
import { loadSeriesTracks, withSeriesTracks } from '../plex/seriesTracks';
import { loadPreferences, preferences, qualityCapKbps } from '../settings/preferences';
import { loadPlaybackCaps } from '../utils/playbackCaps';
import { playerLog } from '../utils/playerLog';

const burnsTextSubtitles = (mode?: PlaybackMode): boolean =>
  Platform.OS === 'web' || (Platform.OS === 'android' && mode !== undefined && mode !== 'direct');

const playableTracks = (item: PlexItem, mediaIndex = 0, mode?: PlaybackMode): PlexTracks | null => {
  const tracks = withSeriesTracks(item, parseTracks(item, mediaIndex));
  return burnsTextSubtitles(mode) ? burnTextSubtitles(tracks) : tracks;
};

const servedTracks = (item: PlexItem, plan: PlaybackPlan, tracks: PlaybackTracks): PlaybackTracks => {
  if (!tracks.subtitleStreamID || !burnsTextSubtitles(plan.kind)) return tracks;
  const served = playableTracks(item, plan.mediaIndex, plan.kind);
  if (!served) return tracks;
  return { ...tracks, ...playbackTracks(served, tracks.audioStreamID ?? null, tracks.subtitleStreamID) };
};

export interface ReadyPlayback {
  status: 'ready';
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
  needsServer: (tracks: PlaybackTracks) => boolean;
  keepTracks: (tracks: PlaybackTracks) => void;
  applyTracks: (tracks: PlaybackTracks, positionMs: number) => boolean;
}

export interface ResumeView {
  item: PlexItem;
  positionMs: number;
}

export type PlaybackState =
  | { status: 'loading'; resume?: ResumeView }
  | ReadyPlayback
  | { status: 'failed'; failure: PlaybackFailure };

let sharedQuality: QualityController = createQualityController();
let lastConnection: string | undefined;
let lastCap: number | null = null;

function capFor(connection: string | undefined): number | null {
  const wanted = Platform.OS === 'web' ? null : qualityCapKbps(preferences().quality);
  if (connection !== 'relay') return wanted;
  return wanted === null ? RELAY_MAX_KBPS : Math.min(wanted, RELAY_MAX_KBPS);
}

export function resetQualityMemory(): void {
  sharedQuality = createQualityController();
  lastConnection = undefined;
  lastCap = null;
}

export function qualityRung(): number {
  return sharedQuality.rung();
}

const failed = (failure: PlaybackFailure): PlaybackState => ({ status: 'failed', failure });

interface Plans {
  item: PlexItem;
  plans: PlaybackPlan[];
  caps: PlaybackCaps;
}

export function usePlayback(ratingKey: string, offsetMs = 0): PlaybackState {
  const { api } = usePlex();
  const [state, setState] = useState<PlaybackState>({ status: 'loading' });
  const plansRef = useRef<Plans | null>(null);
  const indexRef = useRef(0);
  const stopRef = useRef<() => void>(() => undefined);
  const activeRef = useRef(true);
  const runRef = useRef(0);
  const tracksRef = useRef<PlaybackTracks>({});
  const budgetRef = useRef(createRecoveryBudget());
  const connectionRef = useRef<string>('inconnue');

  const open = useCallback(
    async (index: number, startMs: number, run: number): Promise<void> => {
      const loaded = plansRef.current;
      if (!api || !loaded) return;
      const settle = (next: PlaybackState) => {
        if (activeRef.current && runRef.current === run) setState(next);
      };
      const { item, plans } = loaded;
      const plan = plans[index];
      if (!plan) return settle(failed({ kind: 'load' }));
      indexRef.current = index;
      const next = plans.length - 1 - index;
      const playingStep = plan.kind === 'transcode' ? sharedQuality.current() : undefined;
      const decide = (request: PlaybackTracks): PlaybackDecision[] => {
        const decisions = planPlayback(item, loaded.caps, request);
        const sameVersion = decisions.filter((d) => d.kind !== 'refused' && d.mediaIndex === plan.mediaIndex);
        return sameVersion.length > 0 ? sameVersion : decisions;
      };
      const followingIndex = (): number => {
        const following = plans[index + 1];
        if (!following) return index + 1;
        const served = servedTracks(item, following, tracksRef.current);
        if (!served.burnSubtitle) return index + 1;
        const burning = plans.findIndex((candidate, at) => at > index && candidate.kind === 'transcode');
        if (burning < 0) return index + 1;
        tracksRef.current = served;
        return burning;
      };
      const controls = (stop: () => void) => ({
        stop,
        restartAt: (positionMs: number) => {
          stopRef.current();
          setState({ status: 'loading', resume: { item, positionMs } });
          runRef.current += 1;
          void open(index, Math.max(0, Math.round(positionMs)), runRef.current);
        },
        tracks: playableTracks(item, plan.mediaIndex, plan.kind),
        needsServer: (next: PlaybackTracks): boolean => {
          const first = decide(next)[0];
          return first !== undefined && first.kind !== 'refused' && first.kind !== 'direct';
        },
        keepTracks: (next: PlaybackTracks): void => {
          tracksRef.current = next;
        },
        applyTracks: (next: PlaybackTracks, positionMs: number): boolean => {
          let request = next;
          let decisions = decide(request);
          if (decisions[0] && decisions[0].kind !== 'refused') {
            request = servedTracks(item, decisions[0], next);
            if (request !== next) decisions = decide(request);
          }
          const first = decisions[0];
          if (!first || first.kind === 'refused') {
            playerLog('tracks-refused', { reason: first?.kind === 'refused' ? first.reason : 'no-media' });
            return false;
          }
          tracksRef.current = request;
          plansRef.current = { ...loaded, plans: decisions as PlaybackPlan[] };
          stopRef.current();
          setState({ status: 'loading' });
          runRef.current += 1;
          void open(0, Math.max(0, Math.round(positionMs)), runRef.current);
          return true;
        },
        recover: (positionMs: number, reason: string, playedS: number): boolean => {
          if (!budgetRef.current.take(playedS)) return false;
          playerLog('recover', { mode: plan.kind, reason, positionS: Math.round(positionMs / 1000) });
          resetUnderrunMonitors();
          stopRef.current();
          setState({ status: 'loading', resume: { item, positionMs } });
          runRef.current += 1;
          void open(index, Math.max(0, Math.round(positionMs)), runRef.current);
          return true;
        },
        fallback: (positionMs: number, reason: string): boolean => {
          if (next <= 0) return false;
          const target = followingIndex();
          playerLog('fallback', {
            from: plan.kind,
            to: plans[target]?.kind,
            reason,
            positionS: Math.round(positionMs / 1000),
          });
          stopRef.current();
          setState({ status: 'loading', resume: { item, positionMs } });
          runRef.current += 1;
          void open(target, Math.max(0, Math.round(positionMs)), runRef.current);
          return true;
        },
        degrade: (positionMs: number, reason: string): boolean => {
          const quality = sharedQuality;
          let target = index;
          let step: QualityStep | null;
          if (plan.kind === 'transcode') {
            if (playingStep) quality.adopt(playingStep);
            const before = quality.current();
            step = quality.stepDown();
            if (!step) return false;
            playerLog('quality', {
              reason,
              from: before.label,
              to: step.label,
              positionS: Math.round(positionMs / 1000),
            });
          } else {
            target = plans.findIndex((candidate) => candidate.kind === 'transcode');
            if (target < 0) return false;
            step = quality.forFile(plan.media.bitrate);
            quality.adopt(step);
            playerLog('quality', {
              reason,
              from: plan.kind,
              to: step.label,
              positionS: Math.round(positionMs / 1000),
            });
          }
          resetUnderrunMonitors();
          stopRef.current();
          setState({ status: 'loading', resume: { item, positionMs } });
          runRef.current += 1;
          void open(target, Math.max(0, Math.round(positionMs)), runRef.current);
          return true;
        },
        noteStable: (playedS: number): void => {
          if (plan.kind !== 'transcode') return;
          const before = sharedQuality.current();
          const cap = capFor(connectionRef.current) ?? undefined;
          if (!sharedQuality.noteStable(playedS, cap)) return;
          playerLog('quality', {
            reason: 'stable',
            from: before.label,
            to: sharedQuality.current().label,
            applied: 'next-restart',
          });
        },
      });

      if (plan.kind === 'direct') {
        const url = api.mediaUrl(plan.part);
        const probe = await api.probeMedia(url);
        if (!probe.ok) {
          playerLog('probe', { ratingKey, mode: plan.kind, status: probe.status, message: probe.message });
          if (next > 0) return open(followingIndex(), startMs, run);
          return settle(failed({ kind: 'http', probe }));
        }
        playerLog('decision', {
          ratingKey,
          mode: plan.kind,
          connection: connectionRef.current,
          bitrateKbps: plan.facts.bitrateKbps,
          probe: probe.status,
          facts: plan.facts,
          fallbacks: plans.slice(index + 1).map((p) => p.kind),
        });
        if (!activeRef.current || runRef.current !== run) return;
        stopRef.current = () => undefined;
        return settle({
          status: 'ready',
          item,
          url,
          facts: plan.facts,
          mode: plan.kind,
          quality: playedQuality(plan.media, undefined),
          startMs,
          ...controls(() => undefined),
        });
      }

      const session = generateClientId();
      const quality = plan.kind === 'transcode' ? sharedQuality.current() : undefined;
      const prepared = await api.prepareStream({
        ratingKey,
        plan,
        session,
        offsetMs: startMs,
        tracks: tracksRef.current,
        quality,
      });
      if (!prepared.ok) {
        playerLog('probe', { ratingKey, mode: plan.kind, status: prepared.status, message: prepared.message });
        void api.stopStream(session);
        if (next > 0) return open(followingIndex(), startMs, run);
        return settle(failed({ kind: 'http', probe: prepared }));
      }
      if (!activeRef.current || runRef.current !== run) {
        void api.stopStream(session);
        return;
      }
      let stopped = false;
      const keepAlive = setInterval(() => void api.pingStream(session), STREAM_PING_INTERVAL_MS);
      const stop = () => {
        if (stopped) return;
        stopped = true;
        clearInterval(keepAlive);
        void api.stopStream(session);
      };
      stopRef.current = stop;
      playerLog('decision', {
        ratingKey,
        mode: plan.kind,
        connection: connectionRef.current,
        bitrateKbps: quality ? quality.maxVideoBitrateKbps : plan.facts.bitrateKbps,
        quality: quality?.label,
        code: prepared.code,
        facts: plan.facts,
        startS: Math.round(startMs / 1000),
        fallbacks: plans.slice(index + 1).map((p) => p.kind),
      });
      return settle({
        status: 'ready',
        item,
        url: prepared.url,
        facts: plan.facts,
        mode: plan.kind,
        quality: playedQuality(plan.media, quality),
        startMs,
        ...controls(stop),
      });
    },
    [api, ratingKey],
  );

  useEffect(() => {
    activeRef.current = true;
    setPlaybackActive(true);
    resetUnderrunMonitors();
    if (!api) {
      setState(failed({ kind: 'load' }));
      return undefined;
    }
    runRef.current += 1;
    const run = runRef.current;
    setState({ status: 'loading' });
    (async () => {
      const [item, baseCaps] = await Promise.all([
        api.metadata(ratingKey),
        loadPlaybackCaps(),
        loadSeriesTracks(),
        loadPreferences(),
      ]);
      if (!item) {
        playerLog('decision', { ratingKey, mode: 'absent' });
        return setState(failed({ kind: 'load' }));
      }
      const own = parseTracks(item);
      const preferred = withSeriesTracks(item, own);
      const seriesRequest: SelectStreamsRequest | null =
        own && preferred && preferred !== own
          ? {
              partId: own.partId,
              subtitleStreamID: preferred.subtitleId ?? NO_SUBTITLE_ID,
              ...(preferred.audioId !== null ? { audioStreamID: preferred.audioId } : {}),
            }
          : null;
      const connection = api.target?.connection;
      connectionRef.current = connection ?? 'inconnue';
      const cap = capFor(connection);
      const leftRelay = connection === 'local' && lastConnection === 'relay';
      const raised = lastCap !== null && (cap === null || cap > lastCap);
      if (leftRelay || (raised && lastConnection === connection)) sharedQuality = createQualityController();
      lastConnection = connection;
      lastCap = cap;
      if (cap !== null) sharedQuality.capTo(cap);
      let caps =
        cap === null
          ? baseCaps
          : { ...baseCaps, maxDirectKbps: Math.min(cap, baseCaps.maxDirectKbps ?? MAX_DIRECT_BITRATE_KBPS) };
      tracksRef.current = initialPlaybackTracks(playableTracks(item));
      let decisions = planPlayback(item, caps, tracksRef.current);
      if (decisions[0]?.kind === 'refused' && Object.keys(tracksRef.current).length > 0) {
        tracksRef.current = {};
        decisions = planPlayback(item, caps);
      }
      if (decisions[0]?.kind === 'refused' && cap !== null && connection !== 'relay') {
        caps = baseCaps;
        tracksRef.current = initialPlaybackTracks(playableTracks(item));
        decisions = planPlayback(item, caps, tracksRef.current);
      }
      const planned = decisions[0];
      if (planned && planned.kind !== 'refused' && burnsTextSubtitles(planned.kind)) {
        const burned = initialPlaybackTracks(playableTracks(item, 0, planned.kind));
        const replanned = planPlayback(item, caps, burned);
        if (replanned[0] && replanned[0].kind !== 'refused') {
          tracksRef.current = burned;
          decisions = replanned;
        }
      }
      const first = decisions[0];
      if (!first || first.kind === 'refused') {
        const refusal = first ?? { kind: 'refused' as const, reason: 'no-media' as const, facts: null };
        playerLog('decision', { ratingKey, mode: 'refused', reason: refusal.reason, facts: refusal.facts });
        if (activeRef.current && runRef.current === run) {
          setState(failed({ kind: 'refused', reason: refusal.reason, facts: refusal.facts }));
        }
        return undefined;
      }
      if (seriesRequest && preferred) {
        playerLog('tracks', { event: 'series', audioId: preferred.audioId, subtitleId: preferred.subtitleId });
        const persist = api.selectStreams(seriesRequest).catch(() => undefined);
        if (first.kind !== 'direct') await persist;
      }
      plansRef.current = { item, plans: decisions as PlaybackPlan[], caps };
      const durationMs = item.duration ?? first.part.duration;
      return open(0, resumeStartMs(offsetMs, durationMs), run);
    })().catch((error: unknown) => {
      playerLog('load-error', { ratingKey, message: String(error) });
      if (activeRef.current && runRef.current === run) setState(failed({ kind: 'load' }));
    });
    return () => {
      activeRef.current = false;
      stopRef.current();
      setPlaybackActive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, ratingKey]);

  return state;
}

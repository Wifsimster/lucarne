import { IComponentInstance } from '@amazon-devices/react-native-kepler';
import { VideoPlayer, VTTCue, type AudioTrack, type TextTrack } from '@amazon-devices/react-native-w3cmedia';
import type { SubtitleCue } from '@lucarne/plex';
import React from 'react';

declare global {
  var gmedia: VideoPlayer | null | undefined;
}

const SKIP_INTERVAL_SECONDS = 10;
const DEINIT_TIMEOUT_MS = 1500;

interface CueListLike {
  length: number;
  [index: number]: VTTCue | undefined;
}

export type PlayerStage = 'initialisation' | 'métadonnées' | 'surface' | 'première image';

export interface PlayerError {
  code: number | null;
  message: string;
}

export interface VideoHandlerCallbacks {
  onMetadata: (durationSeconds: number) => void;
  onTime: (seconds: number) => void;
  onBuffering: (buffering: boolean) => void;
  onUnderrun?: () => void;
  onPlayingChange: (playing: boolean) => void;
  onFirstFrame: () => void;
  onEnded: () => void;
  onError: (error: PlayerError) => void;
}

interface MediaErrorLike {
  code?: number;
  message?: string;
}

export class VideoHandler {
  public videoRef: React.MutableRefObject<VideoPlayer | null>;
  public videoUri: string;
  public stage: PlayerStage = 'initialisation';
  private callbacks: VideoHandlerCallbacks;
  private firstFrameSeen = false;
  private released = false;
  private subtitleTrack: TextTrack | null = null;
  private initializing: Promise<void> | null = null;

  constructor(
    videoRef: React.MutableRefObject<VideoPlayer | null>,
    videoUri: string,
    callbacks: VideoHandlerCallbacks,
  ) {
    this.videoRef = videoRef;
    this.videoUri = videoUri;
    this.callbacks = callbacks;
  }

  preBufferVideo = async (componentInstance?: IComponentInstance) => {
    this.destroyVideoElements();
    if (this.released) return;

    if (this.videoRef.current == null) {
      this.videoRef.current = new VideoPlayer();
    }
    globalThis.gmedia = this.videoRef.current;

    if (componentInstance) {
      const player = this.videoRef.current;
      void import('./AppOverrideMediaControlHandler.kepler')
        .then(({ AppOverrideMediaControlHandler }) => {
          if (this.released || this.videoRef.current !== player || !player) return undefined;
          return player.setMediaControlFocus(componentInstance, new AppOverrideMediaControlHandler(player, false));
        })
        .catch(() => undefined);
    }

    this.stage = 'initialisation';
    const initializing = this.videoRef.current?.initialize();
    if (!initializing) return;
    this.initializing = initializing.then(
      () => undefined,
      () => undefined,
    );
    initializing
      .then(() => {
        this.initializing = null;
        if (this.released || !this.videoRef.current) return;
        this.setupEventListeners();
        this.stage = 'métadonnées';
        this.loadVideoElements();
      })
      .catch((error: unknown) => {
        this.initializing = null;
        if (!this.released) this.callbacks.onError({ code: null, message: String(error) });
      });
  };

  loadVideoElements = () => {
    const video = this.videoRef.current;
    if (!video) return;
    video.autoplay = false;
    video.preload = 'auto';
    video.defaultSeekIntervalInSec = SKIP_INTERVAL_SECONDS;
    video.src = this.videoUri;
    video.load();
  };

  onLoadedMetadata = () => {
    if (!this.videoRef.current) return;
    this.stage = 'surface';
    this.callbacks.onMetadata(this.videoRef.current.duration || 0);
  };

  onEnded = () => {
    if (this.videoRef.current?.ended) this.callbacks.onEnded();
  };

  onError = () => {
    const raw = (this.videoRef.current as unknown as { error?: MediaErrorLike | null } | null)?.error;
    this.callbacks.onError({ code: raw?.code ?? null, message: raw?.message ?? '' });
  };

  private markFirstFrame = () => {
    if (this.firstFrameSeen) return;
    this.firstFrameSeen = true;
    this.callbacks.onFirstFrame();
  };

  onTimeUpdate = () => {
    if (!this.videoRef.current) return;
    this.callbacks.onTime(this.videoRef.current.currentTime || 0);
    if (!this.videoRef.current.paused) this.markFirstFrame();
    this.callbacks.onBuffering(false);
  };

  onWaiting = () => {
    this.callbacks.onBuffering(true);
    if (!this.videoRef.current?.seeking) this.callbacks.onUnderrun?.();
  };
  onSeeking = () => this.callbacks.onBuffering(true);
  onSeeked = () => this.callbacks.onBuffering(false);

  onPlaying = () => {
    this.callbacks.onBuffering(false);
    this.callbacks.onPlayingChange(true);
    this.markFirstFrame();
  };

  onPause = () => this.callbacks.onPlayingChange(false);

  private listeners = (): Array<[string, () => void]> => [
    ['loadedmetadata', this.onLoadedMetadata],
    ['timeupdate', this.onTimeUpdate],
    ['ended', this.onEnded],
    ['error', this.onError],
    ['waiting', this.onWaiting],
    ['seeking', this.onSeeking],
    ['seeked', this.onSeeked],
    ['playing', this.onPlaying],
    ['pause', this.onPause],
  ];

  setupEventListeners = () => {
    for (const [name, listener] of this.listeners()) this.videoRef.current?.addEventListener(name, listener);
  };

  removeEventListeners = () => {
    for (const [name, listener] of this.listeners()) this.videoRef.current?.removeEventListener(name, listener);
  };

  private deinitialize = (video: VideoPlayer): boolean => {
    try {
      if (video.deinitializeSync(DEINIT_TIMEOUT_MS) === 'success') return true;
    } catch {}
    try {
      void Promise.resolve(video.deinitialize()).catch(() => undefined);
    } catch {}
    return false;
  };

  destroyVideoElements = (): boolean => {
    const video = this.videoRef.current;
    if (!video) return false;
    try {
      video.pause();
    } catch {}
    try {
      this.removeEventListeners();
    } catch {}
    this.subtitleTrack = null;
    this.videoRef.current = null;
    globalThis.gmedia = null;
    const pending = this.initializing;
    if (pending) {
      void pending.then(() => this.deinitialize(video));
      return false;
    }
    return this.deinitialize(video);
  };

  release = (): boolean => {
    this.released = true;
    return this.destroyVideoElements();
  };

  play = () => {
    this.videoRef.current?.play();
  };

  pause = () => {
    this.videoRef.current?.pause();
  };

  seek = (seconds: number) => {
    if (this.videoRef.current) this.videoRef.current.currentTime = seconds;
  };

  isPaused = (): boolean => this.videoRef.current?.paused ?? true;

  bufferedAheadSeconds = (): number => {
    const video = this.videoRef.current;
    const ranges = video?.buffered;
    if (!video || !ranges || ranges.length === 0) return 0;
    const now = video.currentTime || 0;
    try {
      for (let i = 0; i < ranges.length; i += 1) {
        if (ranges.start(i) <= now && ranges.end(i) >= now) return Math.max(0, ranges.end(i) - now);
      }
    } catch {}
    return 0;
  };

  audioTrackCount = (): number => this.videoRef.current?.audioTracks?.length ?? 0;

  setAudioTrack = (index: number): boolean => {
    const list = this.videoRef.current?.audioTracks;
    if (!list || index < 0 || index >= list.length) return false;
    try {
      const at = (i: number): AudioTrack | undefined =>
        (list as unknown as ArrayLike<AudioTrack>)[i] ?? list.getTrackById(String(i));
      const target = at(index);
      if (!target) return false;
      for (let i = 0; i < list.length; i += 1) {
        const track = at(i);
        if (track && i !== index) track.enabled = false;
      }
      target.enabled = true;
      return target.enabled === true;
    } catch {
      return false;
    }
  };

  private clearCues = (track: TextTrack): void => {
    const cues = (track as unknown as { cues?: CueListLike | null }).cues;
    if (!cues) return;
    for (let i = cues.length - 1; i >= 0; i -= 1) {
      const cue = cues[i];
      if (cue) track.removeCue(cue);
    }
  };

  hideSubtitles = (): void => {
    const track = this.subtitleTrack;
    if (!track) return;
    try {
      track.mode = 'disabled';
      this.clearCues(track);
    } catch {}
  };

  showSubtitles = (cues: readonly SubtitleCue[], label: string, language: string): boolean => {
    const video = this.videoRef.current;
    if (!video) return false;
    this.hideSubtitles();
    try {
      const track = this.subtitleTrack ?? video.addTextTrack('subtitles', label, language);
      this.subtitleTrack = track;
      for (const cue of cues) track.addCue(new VTTCue(cue.startMs / 1000, cue.endMs / 1000, cue.text, track));
      track.mode = 'showing';
      return true;
    } catch {
      return false;
    }
  };
}

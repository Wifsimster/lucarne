import React, { useMemo } from 'react';
import Video, {
  SelectedTrackType,
  TextTrackType,
  VideoRef,
  type BufferConfig,
  type TextTracks,
} from 'react-native-video';
import { StyleSheet, Platform, useWindowDimensions } from 'react-native';

export const VIDEO_BUFFER_CONFIG: BufferConfig = {
  minBufferMs: 30000,
  maxBufferMs: 60000,
  bufferForPlaybackMs: 500,
  bufferForPlaybackAfterRebufferMs: 1500,
  backBufferDurationMs: 15000,
};

export const VIDEO_LOAD_RETRY_COUNT = 5;
export const PREFERRED_FORWARD_BUFFER_S = 30;
export const PROGRESS_UPDATE_INTERVAL_MS = 500;

export interface SideSubtitle {
  title: string;
  language: string;
  format: 'srt' | 'vtt';
  uri: string;
}

interface VideoPlayerProps {
  movie: string;
  headerImage: string;
  paused: boolean;
  controls: boolean;
  startPositionMs?: number;
  onBuffer: (isBuffering: boolean) => void;
  onProgress: (currentTime: number) => void;
  onLoad: (duration: number, currentTime?: number) => void;
  onEnd: () => void;
  onError?: (code: number | null, message: string) => void;
  audioIndex?: number | null;
  subtitles?: readonly SideSubtitle[];
  subtitleTitle?: string | null;
}

const VideoPlayer = React.memo(
  React.forwardRef<VideoRef, VideoPlayerProps>(
    (
      {
        movie,
        headerImage,
        paused,
        controls,
        startPositionMs = 0,
        onBuffer,
        onProgress,
        onLoad,
        onEnd,
        onError,
        audioIndex = null,
        subtitles,
        subtitleTitle = null,
      },
      ref,
    ) => {
      const { width } = useWindowDimensions();

      const videoSource = useMemo(
        () => ({
          uri: movie,
          ...(startPositionMs > 0 ? { startPosition: startPositionMs } : {}),
          bufferConfig: VIDEO_BUFFER_CONFIG,
          minLoadRetryCount: VIDEO_LOAD_RETRY_COUNT,
          textTracks: (subtitles ?? []).map((track) => ({
            title: track.title,
            language: track.language as TextTracks[number]['language'],
            type: track.format === 'vtt' ? TextTrackType.VTT : TextTrackType.SUBRIP,
            uri: track.uri,
          })),
        }),
        [movie, startPositionMs, subtitles],
      );
      const selectedAudio = useMemo(
        () => (audioIndex === null ? undefined : { type: SelectedTrackType.INDEX, value: audioIndex }),
        [audioIndex],
      );
      const selectedText = useMemo(
        () =>
          subtitleTitle === null
            ? { type: SelectedTrackType.DISABLED }
            : { type: SelectedTrackType.TITLE, value: subtitleTitle },
        [subtitleTitle],
      );

      const posterConfig = useMemo(
        () =>
          Platform.OS === 'web' || !headerImage
            ? undefined
            : {
                source: { uri: headerImage },
                resizeMode: 'cover' as const,
                style: videoPlayerStyles.poster,
              },
        [headerImage],
      );

      const videoStyle = useMemo(() => [videoPlayerStyles.video, { height: width * (9 / 16) }], [width]);

      return (
        <Video
          ref={ref}
          source={videoSource}
          style={videoStyle}
          controls={controls}
          paused={paused}
          automaticallyWaitsToMinimizeStalling
          preferredForwardBufferDuration={PREFERRED_FORWARD_BUFFER_S}
          progressUpdateInterval={PROGRESS_UPDATE_INTERVAL_MS}
          selectedAudioTrack={selectedAudio}
          selectedTextTrack={selectedText}
          onBuffer={({ isBuffering }) => onBuffer(isBuffering)}
          onProgress={({ currentTime }) => onProgress(currentTime)}
          onLoad={({ duration, currentTime }) => onLoad(duration, currentTime)}
          onEnd={onEnd}
          onError={({ error }) => {
            const code = Number(error.errorCode ?? error.code);
            onError?.(Number.isFinite(code) ? code : null, error.errorString ?? error.localizedDescription ?? '');
          }}
          poster={posterConfig}
          resizeMode="cover"
        />
      );
    },
  ),
);

const videoPlayerStyles = StyleSheet.create({
  video: {
    width: '100%',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
});

export default VideoPlayer;

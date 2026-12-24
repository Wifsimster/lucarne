import { IMediaSessionId, ITimeValue } from '@amazon-devices/kepler-media-controls';
import { KeplerMediaControlHandler, VideoPlayer } from '@amazon-devices/react-native-w3cmedia';

const SKIP_INTERVAL_SECONDS = 10;

/**
 * AppOverrideMediaControlHandler
 *
 * Custom media control handler for Kepler platform that extends KeplerMediaControlHandler.
 * This class handles remote control events from Fire TV remotes and integrates them
 * with the W3C Media VideoPlayer.
 *
 * You can override methods from KeplerMediaControlHandler class as needed.
 * This implementation demonstrates overriding common media control actions.
 */
export class AppOverrideMediaControlHandler extends KeplerMediaControlHandler {
  private videoPlayer: VideoPlayer | null = null;
  private clientOverrideNeeded: boolean = false;
  private static SEEK_BACKWARD: number = -SKIP_INTERVAL_SECONDS;
  private static SEEK_FORWARD: number = SKIP_INTERVAL_SECONDS;

  /**
   * Constructor
   * @param videoPlayer - W3C Media VideoPlayer instance
   * @param overrideNeeded - If true, uses custom handling; if false, uses default handler
   */
  constructor(videoPlayer: VideoPlayer, overrideNeeded: boolean) {
    super();
    this.videoPlayer = videoPlayer;
    this.clientOverrideNeeded = overrideNeeded;
  }

  /**
   * Handles play command from remote control
   */
  async handlePlay(mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      this.videoPlayer?.play();
    } else {
      // Default handler
      super.handlePlay(mediaSessionId);
    }
  }

  /**
   * Handles pause command from remote control
   */
  async handlePause(mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      this.videoPlayer?.pause();
    } else {
      // Default handler
      super.handlePause(mediaSessionId);
    }
  }

  /**
   * Handles stop command from remote control
   */
  async handleStop(mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      this.videoPlayer?.pause();
    } else {
      // Default handler
      super.handleStop(mediaSessionId);
    }
  }

  /**
   * Handles play/pause toggle from remote control
   */
  async handleTogglePlayPause(mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      if (this.videoPlayer?.paused) {
        this.videoPlayer?.play();
      } else {
        this.videoPlayer?.pause();
      }
    } else {
      // Default handler
      super.handleTogglePlayPause(mediaSessionId);
    }
  }

  /**
   * Handles start over command from remote control
   */
  async handleStartOver(mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      this.videoPlayer!.currentTime = 0;
      this.videoPlayer?.play();
    } else {
      // Default handler
      super.handleStartOver(mediaSessionId);
    }
  }

  /**
   * Handles fast forward command from remote control
   * Note: Fast forward/rewind can be disabled here if handled by custom seek bar
   */
  async handleFastForward(_mediaSessionId?: IMediaSessionId) {
    // Optionally implement custom fast forward logic here
  }

  /**
   * Handles rewind command from remote control
   * Note: Fast forward/rewind can be disabled here if handled by custom seek bar
   */
  async handleRewind(_mediaSessionId?: IMediaSessionId) {
    // Optionally implement custom rewind logic here
  }

  /**
   * Handles seek command from remote control
   */
  async handleSeek(position: ITimeValue, mediaSessionId?: IMediaSessionId) {
    if (this.clientOverrideNeeded) {
      // Custom handling
      super.handleSeek(position, mediaSessionId);
    } else {
      // Default handler
      super.handleSeek(position, mediaSessionId);
    }
  }
}

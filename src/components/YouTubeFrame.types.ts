import type { YouTubeControls, YouTubeStatus } from '../services/youtubePlayer';

export interface YouTubeFrameProps {
  /** The player can be told what to do */
  onReady: (controls: YouTubeControls) => void;
  onStatus: (status: YouTubeStatus) => void;
  /** One of YouTube's error codes */
  onError: (code: number) => void;
  /** The player itself couldn't be loaded, e.g. offline */
  onUnavailable: () => void;
}

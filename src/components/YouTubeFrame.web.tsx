import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { YouTubeControls } from '../services/youtubePlayer';
import type { YouTubeFrameProps } from './YouTubeFrame.types';

const API_URL = 'https://www.youtube.com/iframe_api';
const STATUS_MS = 500;
const [ENDED, PLAYING] = [0, 1];

let loading: Promise<any> | null = null;

/** YouTube's player code, loaded with the first video */
function loadApi(): Promise<any> {
  const page = window as any;
  if (page.YT?.Player) return Promise.resolve(page.YT);
  loading ??= new Promise((resolve, reject) => {
    page.onYouTubeIframeAPIReady = () => resolve(page.YT);
    const script = document.createElement('script');
    script.src = API_URL;
    script.onerror = () => {
      // Tried again with the next video
      loading = null;
      script.remove();
      reject(new Error('YouTube did not load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** YouTube's own player, filling its box. Nothing may be drawn over it */
export default function YouTubeFrame(props: YouTubeFrameProps) {
  const box = useRef<View>(null);
  const handlers = useRef(props);
  handlers.current = props;

  useEffect(() => {
    let player: any = null;
    let gone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    // The API swaps this element for its iframe, so React must not own it
    const spot = document.createElement('div');
    (box.current as unknown as HTMLElement).appendChild(spot);
    const report = () => {
      const state = player.getPlayerState?.();
      handlers.current.onStatus({ playing: state === PLAYING, ended: state === ENDED, seconds: player.getCurrentTime?.() ?? 0, duration: player.getDuration?.() ?? 0 });
    };
    const controls: YouTubeControls = {
      load: (videoId, startSeconds, play) => player[play ? 'loadVideoById' : 'cueVideoById']({ videoId, startSeconds }),
      play: () => player.playVideo(),
      pause: () => player.pauseVideo(),
      seek: (seconds) => player.seekTo(seconds, true),
    };
    loadApi().then(
      (YT) => {
        if (gone) return;
        player = new YT.Player(spot, {
          width: '100%',
          height: '100%',
          playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
          events: {
            onReady: () => {
              if (gone) return;
              handlers.current.onReady(controls);
              report();
              timer = setInterval(report, STATUS_MS);
            },
            onStateChange: () => !gone && report(),
            onError: (event: { data: number }) => !gone && handlers.current.onError(event.data),
          },
        });
      },
      () => !gone && handlers.current.onUnavailable()
    );
    return () => {
      gone = true;
      clearInterval(timer);
      player?.destroy?.();
      spot.remove();
    };
  }, []);

  return <View ref={box} style={StyleSheet.absoluteFill} />;
}

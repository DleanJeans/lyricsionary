import Constants from 'expo-constants';
import React, { useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { WebView } from './WebView';
import type { YouTubeControls } from '../services/youtubePlayer';
import type { YouTubeFrameProps } from './YouTubeFrame.types';

const config = Constants.expoConfig;
/** YouTube wants to know which app its player is in: a web address made from the app's ID (else error 153) */
const APP_ORIGIN = `https://${(Platform.OS === 'ios' ? config?.ios?.bundleIdentifier : config?.android?.package) ?? 'com.dleanjeans.lyricsionary'}`;

const PAGE = `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#player{width:100%;height:100%;border:0;display:block}</style>
</head><body><div id="player"></div>
<script>
var player;
function send(type, data) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data })); }
function report() {
  var state = player.getPlayerState();
  send('status', { playing: state === 1, ended: state === 0, seconds: player.getCurrentTime() || 0, duration: player.getDuration() || 0 });
}
function onYouTubeIframeAPIReady() {
  player = new YT.Player('player', {
    width: '100%', height: '100%',
    playerVars: { playsinline: 1, rel: 0, origin: ${JSON.stringify(APP_ORIGIN)} },
    events: {
      onReady: function () { send('ready'); report(); setInterval(report, 500); },
      onStateChange: report,
      onError: function (event) { send('error', event.data); }
    }
  });
}
</script>
<script src="https://www.youtube.com/iframe_api" onerror="send('unavailable')"></script>
</body></html>`;

/** YouTube's own player, filling its box. Nothing may be drawn over it */
export default function YouTubeFrame({ onReady, onStatus, onError, onUnavailable }: YouTubeFrameProps) {
  const webView = useRef<WebView>(null);
  const tell = (script: string) => webView.current?.injectJavaScript(`${script};true;`);
  // One object for the player's life: it tells players apart
  const controls = useRef<YouTubeControls>({
    load: (videoId, startSeconds, play) => tell(`player.${play ? 'loadVideoById' : 'cueVideoById'}(${JSON.stringify({ videoId, startSeconds })})`),
    play: () => tell('player.playVideo()'),
    pause: () => tell('player.pauseVideo()'),
    seek: (seconds) => tell(`player.seekTo(${Number(seconds)}, true)`),
  }).current;

  return (
    <WebView
      ref={webView}
      style={styles.web}
      source={{ html: PAGE, baseUrl: APP_ORIGIN }}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      onMessage={(event: { nativeEvent: { data: string } }) => {
        const { type, data } = JSON.parse(event.nativeEvent.data);
        if (type === 'ready') onReady(controls);
        else if (type === 'status') onStatus(data);
        else if (type === 'error') onError(data);
        else if (type === 'unavailable') onUnavailable();
      }}
    />
  );
}

const styles = StyleSheet.create({
  web: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
});

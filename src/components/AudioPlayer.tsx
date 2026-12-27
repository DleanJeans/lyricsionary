import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { loadedAudio } from '../utils/audioPreload';
import { warnIfQuiet } from '../utils/volumeWarning';

export interface AudioPlayerHandle {
  play: (url: string) => void;
}

interface Props {
  /** Called when a recording ends, or fails to play (failed), e.g. so a voice can say the word instead */
  onFinished: (url: string, failed: boolean) => void;
}

// Plays in a hidden WebView so it needs no native audio module, and upload.wikimedia.org gets the same
// browser requests it serves the Wiktionary page (it rejects some generic user agents)
const PLAYER_HTML = `<!DOCTYPE html><html><body><script>
  var audio = new Audio();
  var current = '';
  var reported = false;
  function finish(failed) {
    // A failed load fires onerror and rejects play(): tell the app once
    if (reported) return;
    reported = true;
    window.ReactNativeWebView.postMessage(JSON.stringify({ url: current, failed: failed === true }));
  }
  audio.onended = function () { finish(false); };
  audio.onerror = function () { finish(true); };
  window.playAudio = function (url, source) {
    audio.pause();
    current = url;
    reported = false;
    audio.src = source || url;
    // play() of a recording cut off by the next one rejects too: only this one's own failure counts
    audio.play().catch(function (e) { if (current === url && !(e && e.name === 'AbortError')) finish(true); });
  };
</script></body></html>`;

const AudioPlayer = forwardRef<AudioPlayerHandle, Props>(({ onFinished }, ref) => {
  const webViewRef = useRef<WebView>(null);
  // A play asked for before the page has loaded, e.g. autoplay as the player first shows
  const loadedRef = useRef(false);
  const pendingRef = useRef<string | null>(null);
  const inject = (url: string) =>
    webViewRef.current?.injectJavaScript(`window.playAudio && window.playAudio(${JSON.stringify(url)}, ${JSON.stringify(loadedAudio(url) ?? null)}); true;`);

  useImperativeHandle(ref, () => ({
    play: (url) => {
      void warnIfQuiet();
      if (loadedRef.current) inject(url);
      else pendingRef.current = url;
    },
  }));

  return (
    <WebView
      ref={webViewRef}
      source={{ html: PLAYER_HTML, baseUrl: 'https://en.wiktionary.org/' }}
      style={styles.player}
      // The WebView's own wrapper is flex: 1, which would stretch the row of buttons it sits in (LYR-375)
      containerStyle={styles.player}
      javaScriptEnabled
      mediaPlaybackRequiresUserAction={false}
      onMessage={(event) => {
        const { url, failed } = parseFinished(event.nativeEvent.data);
        onFinished(url, failed);
      }}
      onLoadEnd={() => {
        loadedRef.current = true;
        if (pendingRef.current) inject(pendingRef.current);
        pendingRef.current = null;
      }}
    />
  );
});

/** The page's message: { url, failed } as JSON */
function parseFinished(data: string): { url: string; failed: boolean } {
  try {
    const parsed = JSON.parse(data);
    if (parsed && typeof parsed.url === 'string') return { url: parsed.url, failed: !!parsed.failed };
  } catch {}
  return { url: data, failed: false };
}

AudioPlayer.displayName = 'AudioPlayer';
export default AudioPlayer;

const styles = StyleSheet.create({
  player: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});

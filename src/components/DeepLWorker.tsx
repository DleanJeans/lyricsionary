import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from './WebView';
import { DEEPL_URL } from '../constants/urls';
import { LANGUAGES, getLanguageNameFromCode } from '../constants/languages';
import { pasteIntoDeepLJS } from '../utils/pasteIntoDeepLJS';
import { deeplTabUrl } from '../utils/deeplTranslation';
import { closeDeepLSession, translateViaExtension } from '../utils/extensionDeepL';

/** DeepL's code for a language name, e.g. de for German */
export const deeplCode = (language: string): string | undefined => {
  const name = getLanguageNameFromCode(language) ?? language;
  return LANGUAGES.find((l) => l.name === name)?.code;
};

/** How long typing must pause before the text goes to DeepL */
export const TYPING_PAUSE_MS = 2500;

// Sends DeepL's source and translation each time the translation changes
const WATCH_JS = `
  (function() {
    if (window.__lyricsionaryWriteWatch) return;
    window.__lyricsionaryWriteWatch = true;
    var last = '';
    var read = function(name) {
      var el = document.querySelector('[name=' + name + ']');
      if (!el) return '';
      return (el.value !== undefined && el.value !== null ? el.value : el.innerText) || '';
    };
    setInterval(function() {
      var target = read('target').trim();
      var source = read('source').trim();
      var key = source + '\\u0000' + target;
      if (!target || key === last) return;
      last = key;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'writeTranslation', source: source, text: target }));
    }, 400);
  })();
  true;
`;

interface Props {
  from: string;
  to: string;
  /** What to translate; changes are pasted in without reloading the page */
  text: string;
  /** Bumped to load DeepL again, e.g. after it was slow */
  reloadKey?: number;
  /** Bumped to send the text at once, without waiting for typing to pause (e.g. on Check) */
  flushKey?: number;
  onTranslation: (source: string, translation: string) => void;
}

/**
 * DeepL's translator page, out of sight, translating Write mode's sentence as it's typed. Opened
 * with the languages and text in its address (#en/de/text); later text is pasted into its box.
 */
export default function DeepLWorker({ from, to, text, reloadKey = 0, flushKey = 0, onTranslation }: Props) {
  const webViewRef = useRef<WebView>(null);
  const loaded = useRef(false);
  // Bumped when the page finishes loading, so text typed meanwhile goes in after the same pause
  const [loadedAt, setLoadedAt] = useState(0);
  const pasted = useRef('');
  const latest = useRef(text);
  const lastFlush = useRef(flushKey);
  latest.current = text;
  // Web: the browser extension translates in a DeepL tab of its own, kept for this worker's later text
  const session = useRef(`write-${Math.random().toString(36).slice(2)}`).current;
  const sentToExtension = useRef('');
  const onTranslationRef = useRef(onTranslation);
  onTranslationRef.current = onTranslation;
  const fromCode = deeplCode(from) ?? 'en';
  const toCode = deeplCode(to) ?? 'de';

  // The page is loaded again only for other languages (or a retry), with the text as it is then
  const url = useMemo(() => {
    pasted.current = latest.current.trim();
    return `${DEEPL_URL}#${fromCode}/${toCode}/${encodeURIComponent(pasted.current)}`;
  }, [fromCode, toCode, reloadKey]);

  useEffect(() => {
    loaded.current = false;
  }, [url]);

  // Web: Retry opens a new DeepL tab and sends the text again at once; closing Write closes the tab
  const retrying = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || reloadKey === 0) return;
    closeDeepLSession(session);
    sentToExtension.current = '';
    retrying.current = true;
  }, [reloadKey]);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
    if (Platform.OS === 'web') closeDeepLSession(session);
  }, []);

  useEffect(() => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const flushing = flushKey !== lastFlush.current;
    lastFlush.current = flushKey;
    const pause = flushing || retrying.current ? 0 : TYPING_PAUSE_MS;
    // A web build can't load DeepL's page: the extension reads it in a background tab (a test can stand in for it)
    if (Platform.OS === 'web') {
      const key = `${fromCode}/${toCode}/${trimmed}`;
      if (key === sentToExtension.current) return;
      const timer = setTimeout(() => {
        sentToExtension.current = key;
        retrying.current = false;
        const fake = (globalThis as { __fakeDeepL?: (text: string, to: string) => string | undefined }).__fakeDeepL;
        const translation = fake
          ? Promise.resolve(fake(trimmed, to) ?? null)
          : translateViaExtension({ url: deeplTabUrl(DEEPL_URL, fromCode, toCode, trimmed), text: trimmed, session });
        // Kept even if the text changed meanwhile: Write mode uses a translation only while its text matches
        translation.then((t) => {
          if (t && mounted.current) onTranslationRef.current(trimmed, t);
        });
      }, pause || 50);
      return () => clearTimeout(timer);
    }
    if (trimmed === pasted.current || !loaded.current) return;
    const timer = setTimeout(() => {
      pasted.current = trimmed;
      webViewRef.current?.injectJavaScript(pasteIntoDeepLJS(trimmed));
    }, pause);
    return () => clearTimeout(timer);
  }, [text, url, loadedAt, flushKey]);

  if (Platform.OS === 'web') return null;

  return (
    <View style={styles.hidden} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <WebView
        key={url}
        ref={webViewRef}
        source={{ uri: url }}
        injectedJavaScript={WATCH_JS}
        onLoadEnd={() => {
          loaded.current = true;
          webViewRef.current?.injectJavaScript(WATCH_JS);
          // Text typed while the page loaded goes in once typing pauses
          setLoadedAt(Date.now());
        }}
        onMessage={(event) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'writeTranslation' && typeof data.text === 'string') onTranslation(String(data.source ?? ''), data.text);
          } catch {
            // Not a message of ours
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Laid out at a phone's size so the page runs as usual, but never seen or touched
  hidden: { position: 'absolute', left: 0, top: 0, width: 360, height: 640, opacity: 0, zIndex: -1 },
});

// Web shim for react-native-webview using a native <iframe>
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { nextFramePageCount } from '../utils/framePages';
import { WEBVIEW_DARK_BACKGROUND, webFrameDarkFilter } from '../utils/darkWeb';

interface WebViewProps {
  source?: { uri?: string };
  style?: any;
  onNavigationStateChange?: (state: { url: string; canGoBack?: boolean; title?: string }) => void;
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onMessage?: (event: any) => void;
  javaScriptEnabled?: boolean;
  ref?: any;
}

const WebView = React.forwardRef<any, WebViewProps>(
  ({ source, style, onLoadStart, onLoadEnd, onNavigationStateChange }, ref) => {
    const iframeRef = React.useRef<HTMLIFrameElement>(null);

    // A cross-origin iframe doesn't tell us its URL or history, but every page it loads is one more
    // entry in the browser's history, so counting loads tells whether Back has a page to return to
    const pages = React.useRef(0);
    const goingBack = React.useRef(false);
    React.useEffect(() => {
      pages.current = 0;
      goingBack.current = false;
    }, [source?.uri]);

    React.useImperativeHandle(ref, () => ({
      injectJavaScript: () => {
        // Cannot inject JS into cross-origin iframes; no-op on web
      },
      goBack: () => {
        if (pages.current <= 1) return;
        goingBack.current = true;
        window.history.back();
      },
    }));

    return (
      <View style={[styles.container, style]}>
        <iframe
          ref={iframeRef}
          src={source?.uri}
          style={{ ...iframeStyles, filter: webFrameDarkFilter(source?.uri) }}
          onLoad={() => {
            pages.current = nextFramePageCount(pages.current, goingBack.current);
            goingBack.current = false;
            onNavigationStateChange?.({ url: '', canGoBack: pages.current > 1 });
            onLoadEnd?.();
          }}
          title="WebView"
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
      </View>
    );
  }
);

WebView.displayName = 'WebView';
export { WebView };
export default WebView;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: WEBVIEW_DARK_BACKGROUND },
});

const iframeStyles: React.CSSProperties = {
  width: '100%',
  height: '100%',
  border: 'none',
  colorScheme: 'dark', // hint only: Google and Wiktionary ignore it, so webFrameDarkFilter darkens them
  flex: 1,
};

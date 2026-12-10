// Native: react-native-webview with a dark backdrop, and Google darkened
import React from 'react';
import RNWebView, { WebViewProps } from 'react-native-webview';
import { darkWebViewProps } from '../utils/darkWeb';

const WebView = React.forwardRef<RNWebView, WebViewProps>((props, ref) => {
  const uri = (props.source as { uri?: string } | undefined)?.uri;
  return <RNWebView {...darkWebViewProps(uri)} {...props} ref={ref} />;
});

WebView.displayName = 'WebView';
type WebView = RNWebView; // so `useRef<WebView>` still works
export { WebView };
export default WebView;

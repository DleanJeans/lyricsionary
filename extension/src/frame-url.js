// Runs in a Wiktionary or Google page shown in a frame. The web app can't read the address of another
// site's frame, so its Word Editor asks, and "Open in new tab" opens the page on screen (LYR)
(() => {
  if (window.parent === window) return;
  let appOrigin = null;
  const report = () =>
    window.parent.postMessage(
      { source: 'lyricsionary-extension', type: 'frame-url', url: location.href, title: document.title },
      appOrigin,
    );
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.source !== 'lyricsionary-app' || event.data.type !== 'frame-url?') return;
    // Only the app is told where the frame is
    const { protocol, hostname } = new URL(event.origin);
    const isApp = (protocol === 'https:' && hostname === 'lyricsionary.expo.app') || hostname === 'localhost';
    if (!isApp) return;
    appOrigin = event.origin;
    report();
  });
  // A jump to a heading loads nothing, so the app isn't going to ask again
  window.addEventListener('hashchange', () => appOrigin && report());
})();

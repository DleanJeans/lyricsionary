// Runs in a Wiktionary or Google page shown in a frame. The web app can't read the address of another
// site's frame, so its Word Editor asks, and "Open in new tab" opens the page on screen (LYR)
(() => {
  if (window.parent === window) return;
  let appOrigin = null;
  const tell = (message) => window.parent.postMessage({ source: 'lyricsionary-extension', ...message }, appOrigin);
  const report = () => tell({ type: 'frame-url', url: location.href, title: document.title });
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
  // A page that refuses to be framed (Wiktionary's edit pages) shows an error no script runs in, so the
  // app is told where a link goes before the frame follows it
  document.addEventListener('click', (event) => {
    if (!appOrigin || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = event.target?.closest?.('a[href]');
    if (!link || (link.target && link.target !== '_self')) return;
    if (/^https?:/.test(link.href) && link.href.split('#')[0] !== location.href.split('#')[0]) {
      tell({ type: 'frame-leaving', url: link.href });
    }
  });
})();

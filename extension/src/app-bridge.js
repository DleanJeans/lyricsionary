// Runs in the Lyricsionary web app's tab and passes songs from the extension into the page with postMessage.
// The app says when it's ready to take one (src/hooks/useExtensionImport.ts), since it may still be loading
(() => {
  const APP = 'lyricsionary-app';
  const EXTENSION = 'lyricsionary-extension';
  let appReady = false;
  const queue = [];

  const flush = () => {
    if (!appReady) return;
    while (queue.length) {
      window.postMessage(
        {
          source: EXTENSION,
          type: 'import',
          payload: queue.shift(),
        },
        window.location.origin,
      );
    }
  };
  const enqueue = (payload) => {
    if (!payload) return;
    queue.push(payload);
    flush();
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== APP) return;
    if (event.data.type === 'ready') {
      appReady = true;
      flush();
    }
  });
  // The app may have started before this script ran: ask it to say it's ready again
  window.postMessage(
    {
      source: EXTENSION,
      type: 'hello',
    },
    window.location.origin,
  );

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'lyricsionary-import') enqueue(message.payload);
  });
  chrome.runtime
    .sendMessage({
      type: 'bridge-ready',
    })
    .then(
      (response) => enqueue(response?.payload),
      () => {},
    );
})();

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
    // The app asks for a word's IPA: Google is searched in a background tab and the IPA comes back by message.
    // The ack tells the app this extension is installed, so it doesn't fall back to copying
    if (event.data.type === 'ipa-lookup' && typeof event.data.id === 'string') {
      window.postMessage({ source: EXTENSION, type: 'ipa-ack', id: event.data.id }, window.location.origin);
      chrome.runtime.sendMessage({ type: 'ipa-lookup', id: event.data.id, url: event.data.url }).catch(() => {});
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
    if (message?.type === 'lyricsionary-ipa-result') {
      window.postMessage(
        { source: EXTENSION, type: 'ipa-result', id: message.id, results: message.results },
        window.location.origin,
      );
    }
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

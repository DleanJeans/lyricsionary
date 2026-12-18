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
    // Tells the app what this version of the extension can do, so it knows before a click whether to use it
    if (event.data.type === 'ready' || event.data.type === 'ping') {
      window.postMessage({ source: EXTENSION, type: 'features', deepl: true }, window.location.origin);
    }
    // The app asks for a word's IPA: Google is searched in a background tab and the IPA comes back by message.
    // The ack tells the app this extension is installed, so it doesn't fall back to copying
    if (event.data.type === 'ipa-lookup' && typeof event.data.id === 'string') {
      window.postMessage({ source: EXTENSION, type: 'ipa-ack', id: event.data.id }, window.location.origin);
      chrome.runtime.sendMessage({ type: 'ipa-lookup', id: event.data.id, url: event.data.url }).catch(() => {});
    }
    // The app asks DeepL for a translation (DeepL can't load inside the web app): it's read in a background tab
    if (event.data.type === 'deepl-translate' && typeof event.data.id === 'string') {
      window.postMessage({ source: EXTENSION, type: 'deepl-ack', id: event.data.id }, window.location.origin);
      const { id, url, text, session } = event.data;
      chrome.runtime.sendMessage({ type: 'deepl-translate', id, url, text, session }).catch(() => {});
    }
    if (event.data.type === 'deepl-close') {
      chrome.runtime.sendMessage({ type: 'deepl-close', session: event.data.session }).catch(() => {});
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
    if (message?.type === 'lyricsionary-deepl-result') {
      window.postMessage(
        { source: EXTENSION, type: 'deepl-result', id: message.id, text: message.text, from: message.from },
        window.location.origin,
      );
    }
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

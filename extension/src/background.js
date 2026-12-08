// Hands a song from the popup to the Lyricsionary web app: to its open tab, or to a new one, which picks the
// song up through app-bridge.js once it loads
if (typeof LYRICSIONARY_APP_URL === 'undefined' && typeof importScripts === 'function') importScripts('config.js');

const PENDING_KEY = 'pendingImport';

// A match pattern like https://lyricsionary.expo.app/* or http://localhost/* (any port) as a test for a URL
const matchesApp = (url) =>
  LYRICSIONARY_APP_MATCHES.some((pattern) => {
    const [, scheme, host] = pattern.match(/^(\w+):\/\/([^/]+)\//) || [];
    try {
      const u = new URL(url);
      return u.protocol === `${scheme}:` && u.hostname === host;
    } catch (e) {
      return false;
    }
  });

async function findAppTab() {
  const tabs = await chrome.tabs.query({});
  // The live site first, then a dev server
  return (
    tabs.find((t) => t.url && t.url.startsWith(LYRICSIONARY_APP_URL)) || tabs.find((t) => t.url && matchesApp(t.url))
  );
}

async function sendToApp(payload) {
  const tab = await findAppTab();
  if (tab) {
    await chrome.tabs.update(tab.id, {
      active: true,
    });
    await chrome.windows.update(tab.windowId, {
      focused: true,
    });
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'lyricsionary-import',
        payload,
      });
      return {
        ok: true,
        opened: false,
      };
    } catch (e) {
      // The tab was open before the extension was installed, so it has no bridge yet: reload it
      await chrome.storage.session.set({
        [PENDING_KEY]: payload,
      });
      await chrome.tabs.reload(tab.id);
      return {
        ok: true,
        opened: false,
      };
    }
  }
  await chrome.storage.session.set({
    [PENDING_KEY]: payload,
  });
  await chrome.tabs.create({
    url: `${LYRICSIONARY_APP_URL}editor`,
  });
  return {
    ok: true,
    opened: true,
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'send-to-app') {
    sendToApp(message.payload).then(sendResponse, (e) =>
      sendResponse({
        ok: false,
        error: String(e?.message || e),
      }),
    );
    return true;
  }
  // A newly loaded app tab asks for a song waiting for it
  if (message?.type === 'bridge-ready' && sender.tab) {
    chrome.storage.session.get(PENDING_KEY).then((stored) => {
      const payload = stored[PENDING_KEY] || null;
      if (payload) chrome.storage.session.remove(PENDING_KEY);
      sendResponse({
        payload,
      });
    });
    return true;
  }
  return false;
});

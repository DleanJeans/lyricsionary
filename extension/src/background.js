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

// IPA lookups for the app: a Google tab opened in the background, read by google-ipa.js, then closed
const LOOKUPS_KEY = 'ipaLookups';
const LOOKUP_TIMEOUT_MS = 25000;

async function getLookups() {
  return (await chrome.storage.session.get(LOOKUPS_KEY))[LOOKUPS_KEY] || {};
}

async function finishLookup(googleTabId, results) {
  const lookups = await getLookups();
  const lookup = lookups[googleTabId];
  if (!lookup) return;
  delete lookups[googleTabId];
  await chrome.storage.session.set({ [LOOKUPS_KEY]: lookups });
  chrome.tabs.remove(googleTabId).catch(() => {});
  chrome.tabs.sendMessage(lookup.appTabId, { type: 'lyricsionary-ipa-result', id: lookup.id, results }).catch(() => {});
}

async function startIpaLookup(appTabId, id, url) {
  if (typeof url !== 'string' || !/^https:\/\/www\.google\.com\/search\?/.test(url)) return;
  // In the background, so the user stays in the app
  const tab = await chrome.tabs.create({ url, active: false });
  const lookups = await getLookups();
  lookups[tab.id] = { appTabId, id };
  await chrome.storage.session.set({ [LOOKUPS_KEY]: lookups });
  setTimeout(() => finishLookup(tab.id, []), LOOKUP_TIMEOUT_MS);
}

chrome.tabs.onRemoved.addListener((tabId) => finishLookup(tabId, []));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'ipa-lookup' && sender.tab) {
    startIpaLookup(sender.tab.id, message.id, message.url).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === 'ipa-tab-ready' && sender.tab) {
    getLookups().then((lookups) => sendResponse({ lookup: !!lookups[sender.tab.id] }));
    return true;
  }
  if (message?.type === 'ipa-found' && sender.tab) {
    finishLookup(sender.tab.id, Array.isArray(message.results) ? message.results.slice(0, 4) : []);
    return false;
  }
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

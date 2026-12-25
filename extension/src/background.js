// Hands a song from the popup to the Lyricsionary web app: to its open tab, or to a new one, which picks the
// song up through app-bridge.js once it loads
if (typeof LYRICSIONARY_APP_URL === 'undefined' && typeof importScripts === 'function') importScripts('config.js');
// Chrome, Edge, Brave: reloads the extension when newer files are in its folder (Firefox runs no importScripts)
if (typeof importScripts === 'function') importScripts('self-update.js');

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

// DeepL for the app (DeepL can't load inside the web app): a DeepL tab opened in the background, read by
// deepl.js. A request with a session (Write mode) keeps its tab for the next text; others close it once read
const DEEPL_KEY = 'deeplTabs';
const DEEPL_TIMEOUT_MS = 40000;
const isDeepLUrl = (url) => typeof url === 'string' && /^https:\/\/www\.deepl\.com\/([a-z]{2}\/)?translator#/.test(url);
// The languages in a DeepL address (#de/en/text), so a session's tab is opened again for other languages
const deeplLanguages = (url) => (url.split('#')[1] || '').split('/').slice(0, 2).join('/');

async function getDeepLTabs() {
  return (await chrome.storage.session.get(DEEPL_KEY))[DEEPL_KEY] || {};
}
async function setDeepLTabs(tabs) {
  await chrome.storage.session.set({ [DEEPL_KEY]: tabs });
}

function sendDeepLResult(entry, text) {
  if (!entry?.pending) return;
  chrome.tabs
    .sendMessage(entry.appTabId, { type: 'lyricsionary-deepl-result', id: entry.pending.id, text, from: entry.pending.text })
    .catch(() => {});
}

async function closeDeepLTab(deeplTabId) {
  const tabs = await getDeepLTabs();
  const entry = tabs[deeplTabId];
  if (!entry) return;
  delete tabs[deeplTabId];
  await setDeepLTabs(tabs);
  sendDeepLResult(entry, '');
  chrome.tabs.remove(Number(deeplTabId)).catch(() => {});
}

async function finishDeepL(deeplTabId, source, text) {
  const tabs = await getDeepLTabs();
  const entry = tabs[deeplTabId];
  // Only the translation of the text asked for last; an older one is of text the app no longer has
  if (!entry?.pending || entry.pending.text.replace(/\s+/g, ' ').trim() !== String(source).replace(/\s+/g, ' ').trim()) return;
  sendDeepLResult(entry, text);
  if (!entry.session) {
    delete tabs[deeplTabId];
    await setDeepLTabs(tabs);
    chrome.tabs.remove(Number(deeplTabId)).catch(() => {});
    return;
  }
  entry.pending = null;
  await setDeepLTabs(tabs);
}

async function startDeepL(appTabId, id, url, text, session) {
  if (!isDeepLUrl(url) || typeof text !== 'string' || !text.trim()) return;
  const pending = { id, text };
  const tabs = await getDeepLTabs();
  if (session) {
    const found = Object.entries(tabs).find(([, e]) => e.appTabId === appTabId && e.session === session);
    if (found) {
      const [tabId, entry] = found;
      if (deeplLanguages(entry.url) === deeplLanguages(url)) {
        // The same tab, with the new text put in its box. A request still waiting is answered with nothing
        sendDeepLResult(entry, '');
        entry.pending = pending;
        entry.url = url;
        await setDeepLTabs(tabs);
        chrome.tabs.sendMessage(Number(tabId), { type: 'deepl-text', text }).catch(() => {});
        setTimeout(() => serially(() => timeOutDeepL(tabId, id)), DEEPL_TIMEOUT_MS);
        return;
      }
      await closeDeepLTab(tabId);
    }
  }
  // In the background, so the user stays in the app
  const tab = await chrome.tabs.create({ url, active: false });
  const latest = await getDeepLTabs();
  latest[tab.id] = { appTabId, session: session || null, url, pending };
  await setDeepLTabs(latest);
  setTimeout(() => serially(() => timeOutDeepL(String(tab.id), id)), DEEPL_TIMEOUT_MS);
}

// A request with no translation in time is answered with nothing; a one-off tab closes
async function timeOutDeepL(deeplTabId, id) {
  const tabs = await getDeepLTabs();
  const entry = tabs[deeplTabId];
  if (!entry?.pending || entry.pending.id !== id) return;
  if (!entry.session) return closeDeepLTab(deeplTabId);
  sendDeepLResult(entry, '');
  entry.pending = null;
  await setDeepLTabs(tabs);
}

// Closes the DeepL tabs of an app tab (one session, or all when the app tab closed or reloaded)
async function closeDeepLTabsOf(appTabId, session) {
  const tabs = await getDeepLTabs();
  for (const [tabId, entry] of Object.entries(tabs)) {
    if (entry.appTabId === appTabId && (!session || entry.session === session)) await closeDeepLTab(tabId);
  }
}

// One change to the DeepL tabs at a time, as each reads and writes the whole list
let deeplQueue = Promise.resolve();
const serially = (fn) => {
  const run = deeplQueue.then(fn, fn);
  deeplQueue = run.catch(() => {});
  return run;
};

chrome.tabs.onRemoved.addListener((tabId) =>
  serially(async () => {
    const tabs = await getDeepLTabs();
    if (tabs[tabId]) {
      // The user closed the DeepL tab
      sendDeepLResult(tabs[tabId], '');
      delete tabs[tabId];
      await setDeepLTabs(tabs);
    }
    await closeDeepLTabsOf(tabId);
  }),
);

// A lyrics search the app opens ("Get lyrics", "Search lyrics on Google") is read without a click: its tab is
// watched, through whatever pages the user opens there, until one has lyrics, which are sent to the app
const AUTO_KEY = 'autoReads';
const AUTO_READ_MS = 10 * 60 * 1000;
const reading = new Set();

// The search a Google address is for
const searchOf = (url) => {
  try {
    const u = new URL(url);
    return u.hostname === 'www.google.com' && u.pathname === '/search' ? u.searchParams.get('q') : null;
  } catch (e) {
    return null;
  }
};

// One change to the watched tabs at a time. asked: searches whose tab isn't known yet; tabs: since when watched
let autoQueue = Promise.resolve();
const changeAutoReads = (change) => {
  const run = autoQueue.then(async () => {
    const stored = (await chrome.storage.session.get(AUTO_KEY))[AUTO_KEY];
    const fresh = (at) => Date.now() - at < AUTO_READ_MS;
    const state = {
      asked: (stored?.asked || []).filter((a) => fresh(a.at)),
      tabs: Object.fromEntries(Object.entries(stored?.tabs || {}).filter(([, at]) => fresh(at))),
    };
    const result = change(state);
    await chrome.storage.session.set({ [AUTO_KEY]: state });
    return result;
  });
  autoQueue = run.catch(() => {});
  return run;
};

// Starts watching a tab that shows a search asked for, and says whether the tab is watched
const watched = (tab) =>
  changeAutoReads((state) => {
    const search = searchOf(tab.pendingUrl || tab.url || '');
    const i = search === null ? -1 : state.asked.findIndex((a) => a.search === search);
    if (i >= 0) {
      state.asked.splice(i, 1);
      state.tabs[tab.id] = Date.now();
    }
    return !!state.tabs[tab.id];
  });

async function autoRead(tabId) {
  if (reading.has(tabId)) return;
  reading.add(tabId);
  const run = async (func) =>
    (await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func }))[0]?.result;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['scrapers.js'] });
    // Long enough for an AI answer to be written
    if (!(await run(() => window.__lyricsionaryDetect(10000)))) return;
    const scraped = await run(() => window.__lyricsionaryScrape());
    if (scraped?.type !== 'lyrics' || scraped.fallback || !(scraped.text.trim() || scraped.translation)) return;
    await changeAutoReads((state) => delete state.tabs[tabId]);
    const { logs, fallback, ...payload } = scraped;
    await sendToApp(payload);
  } catch (e) {
    // A site the extension may not read, or the page was left meanwhile: the next page is tried
  } finally {
    reading.delete(tabId);
  }
}

async function askAutoRead(url) {
  const search = searchOf(url);
  if (search === null) return;
  await changeAutoReads((state) => state.asked.push({ search, at: Date.now() }));
  // The tab may have opened before the message got here
  for (const tab of await chrome.tabs.query({})) {
    if (searchOf(tab.pendingUrl || tab.url || '') === search && (await watched(tab)) && tab.status === 'complete')
      autoRead(tab.id);
  }
}

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (!change.url && change.status !== 'complete') return;
  if ((await watched({ ...tab, id: tabId })) && change.status === 'complete') autoRead(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => changeAutoReads((state) => delete state.tabs[tabId]));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'auto-read' && sender.tab) {
    askAutoRead(message.url);
    return false;
  }
  // The app's bridge checks it can reach the extension (LYR-184)
  if (message?.type === 'bridge-ping') {
    sendResponse({ ok: true });
    return false;
  }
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
  if (message?.type === 'deepl-translate' && sender.tab) {
    serially(() => startDeepL(sender.tab.id, message.id, message.url, message.text, message.session)).then(
      () => sendResponse({ ok: true }),
      () => sendResponse({ ok: false }),
    );
    return true;
  }
  if (message?.type === 'deepl-close' && sender.tab) {
    if (typeof message.session === 'string') serially(() => closeDeepLTabsOf(sender.tab.id, message.session));
    return false;
  }
  // deepl.js asks whether its tab is one of ours, and for the text to translate
  if (message?.type === 'deepl-tab-ready' && sender.tab) {
    // After startDeepL has saved the tab, as it may still be at it when the page loads
    serially(getDeepLTabs).then((tabs) => sendResponse({ text: tabs[sender.tab.id]?.pending?.text ?? (tabs[sender.tab.id] ? '' : null) }));
    return true;
  }
  // deepl.js couldn't put the text in DeepL's box: a new tab takes the page's place, with the text in its address
  // (the address changing only after the # doesn't load the page again)
  if (message?.type === 'deepl-reload' && sender.tab) {
    const tabId = sender.tab.id;
    serially(async () => {
      const tabs = await getDeepLTabs();
      const entry = tabs[tabId];
      if (!entry?.pending || entry.pending.text !== message.text) return;
      const tab = await chrome.tabs.create({ url: entry.url, active: false });
      delete tabs[tabId];
      tabs[tab.id] = entry;
      await setDeepLTabs(tabs);
      chrome.tabs.remove(tabId).catch(() => {});
    }).catch(() => {});
    return false;
  }
  if (message?.type === 'deepl-found' && sender.tab) {
    serially(() => finishDeepL(String(sender.tab.id), message.source, typeof message.text === 'string' ? message.text : ''));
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
    // A newly loaded app page: DeepL tabs the page before it kept open are of no use any more
    serially(() => closeDeepLTabsOf(sender.tab.id));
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

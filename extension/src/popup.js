// The toolbar popup: on a button press, reads the lyrics on the page with the app's scrapers (scrapers.js) and sends them to the app
const main = document.getElementById('main');

const ICONS = {
  send: '<svg viewBox="0 0 24 24"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M3 5h18v2H3zm0 6h18v2H3zm0 6h12v2H3z"/></svg>',
};

const SITES = 'Genius, Google, Musixmatch, Letras, LyricsTranslate, Lyricsify, Paroles-Musique, SongLyrics, Lyrics.com and LyricFind';

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );

let displayNames = null;
try {
  displayNames = new Intl.DisplayNames(
    [
      'en',
    ],
    {
      type: 'language',
    },
  );
} catch (e) {}
const languageName = (code) => {
  if (!code) return '';
  if (/^romani[sz]ation$/i.test(code)) return 'Romanization';
  try {
    const name = displayNames?.of(code);
    if (name && name !== code) return name;
  } catch (e) {}
  return code;
};

const siteName = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return '';
  }
};

const firstLines = (text, count = 4) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, count)
    .join('\n');

async function run(tabId, func, world = 'MAIN') {
  const [result] = await chrome.scripting.executeScript({
    target: {
      tabId,
    },
    world,
    func,
  });
  return result?.result;
}

async function readPage(tab) {
  await chrome.scripting.executeScript({
    target: {
      tabId: tab.id,
    },
    world: 'MAIN',
    files: [
      'scrapers.js',
    ],
  });
  const selection = await run(tab.id, () => String(window.getSelection() || '').trim(), 'ISOLATED');
  const hasLyrics = await run(tab.id, () => window.__lyricsionaryDetect());
  const scraped = await run(tab.id, () => window.__lyricsionaryScrape());
  return {
    selection,
    hasLyrics,
    scraped,
  };
}

// What the app gets: the scraper's message, the same one the phone's Web screen gets
const payloadOf = (scraped) => {
  const { logs, fallback, ...payload } = scraped;
  return payload;
};

async function send(payload, button) {
  button.disabled = true;
  const response = await chrome.runtime.sendMessage({
    type: 'send-to-app',
    payload,
  });
  if (!response?.ok) {
    button.disabled = false;
    main.insertAdjacentHTML(
      'beforeend',
      `<div class="error">Couldn't send it: ${escapeHtml(response?.error || 'unknown error')}</div>`,
    );
    return;
  }
  main.insertAdjacentHTML('beforeend', `<div class="done">${ICONS.check}Sent. It's open in the Editor.</div>`);
  setTimeout(() => window.close(), 1200);
}

function button(label, icon, primary, onClick) {
  const el = document.createElement('button');
  if (primary) el.className = 'primary';
  el.innerHTML = `${icon}${escapeHtml(label)}`;
  el.addEventListener('click', () => onClick(el));
  main.appendChild(el);
  return el;
}

// The page's selection, sent as lyrics of their own, e.g. from a site the scrapers don't know
const selectionPayload = (tab, selection) => ({
  type: 'lyrics',
  text: selection,
  title: tab.title || '',
  url: tab.url || '',
  languageCode: '',
});

function showLyrics(tab, scraped, selection) {
  const versions = Array.isArray(scraped.geniusVersions) ? scraped.geniusVersions : [];
  const shown = scraped.text.trim() ? scraped.text : scraped.translation;
  const lineCount = shown.split('\n').filter((l) => l.trim()).length;
  const details = [
    siteName(scraped.url),
    languageName(scraped.languageCode),
    `${lineCount} lines`,
  ]
    .filter(Boolean)
    .join(' · ');
  let pills = '';
  if (versions.length > 1) {
    pills = `<div class="muted" style="margin-top:2px">Versions on this page</div><div class="pills">${versions
      .map((v) => {
        const label = v.isOriginal
          ? `Original${v.language ? ` · ${languageName(v.language)}` : ''}`
          : languageName(v.language);
        return v.text
          ? `<span class="pill ok">${ICONS.check}${escapeHtml(label)}</span>`
          : `<span class="pill off" title="Genius didn't let the extension read it, open that version and send it from there">${escapeHtml(label)}</span>`;
      })
      .join('')}</div>`;
  } else if (scraped.translation) {
    pills = `<div class="pills"><span class="pill ok">${ICONS.check}Original</span><span class="pill ok">${ICONS.check}${escapeHtml(languageName(scraped.translationLanguage) || 'Translation')}</span></div>`;
  }
  main.innerHTML = `
    <div class="title">${escapeHtml(tab.title || '')}</div>
    <div class="muted">${escapeHtml(details)}</div>
    <div class="preview">${escapeHtml(firstLines(shown))}</div>
    ${pills}`;
  button('Send to Lyricsionary', ICONS.send, true, (el) => send(payloadOf(scraped), el));
  if (selection)
    button('Send only the selected text', ICONS.text, false, (el) => send(selectionPayload(tab, selection), el));
  button('Copy lyrics', ICONS.copy, false, async (el) => {
    await navigator.clipboard.writeText(shown);
    el.innerHTML = `${ICONS.check}Copied`;
  });
}

function showNoLyrics(tab, scraped, selection) {
  main.innerHTML = `
    <div>No lyrics found on this page.</div>
    <div class="muted" style="margin-top:4px">Works on ${SITES}. On another site, select the lyrics and click the button again.</div>`;
  if (selection) {
    button('Send the selected text', ICONS.send, true, (el) => send(selectionPayload(tab, selection), el));
  }
  if (scraped?.type === 'lyrics' && scraped.text) {
    button('Send the page text anyway', ICONS.text, !selection, (el) => send(payloadOf(scraped), el));
  }
}

function showMessage(text) {
  main.innerHTML = `<div class="muted">${escapeHtml(text)}</div>`;
}

async function read(tab) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div>Reading the page…</div>';
  try {
    const { selection, hasLyrics, scraped } = await readPage(tab);
    if (scraped?.type === 'lyrics' && (scraped.text.trim() || scraped.translation) && hasLyrics && !scraped.fallback) {
      showLyrics(tab, scraped, selection);
    } else {
      showNoLyrics(tab, scraped, selection);
    }
  } catch (e) {
    // e.g. the store's own pages, which no extension may read
    showMessage(`This page can't be read: ${e?.message || e}`);
  }
}

// Nothing is read until the button is pressed
function showStart(tab) {
  main.innerHTML = `
    <div class="title">${escapeHtml(tab.title || '')}</div>
    <div class="muted">${escapeHtml(siteName(tab.url))}</div>`;
  button('Read this page', ICONS.text, true, () => read(tab));
}

document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;

(async () => {
  // ?tab=<id> reads another tab, for testing the popup opened as a page
  const tabParam = Number(new URLSearchParams(window.location.search).get('tab'));
  const [tab] = tabParam
    ? [
        await chrome.tabs.get(tabParam),
      ]
    : await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
  if (!tab?.id || !/^https?:/.test(tab.url || '')) {
    showMessage('Open a lyrics page first, then click the button.');
    return;
  }
  if (tab.url.startsWith(LYRICSIONARY_APP_URL)) {
    showMessage('This is Lyricsionary itself. Open a lyrics page, then click the button.');
    return;
  }
  showStart(tab);
})();

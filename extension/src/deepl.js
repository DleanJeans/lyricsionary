// Runs on DeepL's translator. Only works in a tab the extension itself opened for the Lyricsionary app
// (background.js knows which tabs): it waits for the translation of the text the app asked for, sends it,
// and puts later text into the box when the app keeps the tab for more (Write mode)
(() => {
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  // DeepL's source and target boxes: a textarea, or a contenteditable with the same name
  const box = (name) =>
    document.querySelector(`d-textarea[name=${name}] [contenteditable]`) || document.querySelector(`[name=${name}]`);
  const read = (name) => {
    const el = box(name);
    if (!el) return '';
    return (el.value !== undefined && el.value !== null ? el.value : el.innerText) || '';
  };

  // A translation counts once it's of the text asked for and isn't DeepL's "[...]" placeholder. It's read only
  // once the boxes have stopped changing for a moment, as DeepL fills it in as it goes
  const translationReady = (source, expected, target) =>
    norm(source) === norm(expected) && !!norm(target) && !/^\[\.\.\.\]$/.test(norm(target));

  // Puts text in DeepL's box the way a paste would, so its editor takes it in (the tab is in the background
  // and may not have focus, so the selection is set by hand)
  const write = (text) => {
    const el = box('source');
    if (!el) return;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    // Not a box that can be typed in: the page is loaded again with the text instead (see expect)
    if (!el.isContentEditable) return;
    const selectAll = () => {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    };
    selectAll();
    try {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    } catch (e) {
      // No synthetic paste in this browser
    }
    // DeepL's editor shows a paste a moment later: type it in only if the paste didn't take
    setTimeout(() => {
      if (expected !== text || norm(read('source')) === norm(text)) return;
      selectAll();
      document.execCommand('insertText', false, text);
    }, 400);
  };

  let expected = null;
  let sent = '';
  // The translation of the text before, which stays in the box a moment after new text goes in
  let stale = '';
  let expectedAt = 0;
  const check = () => {
    if (expected === null) return;
    const source = read('source');
    const target = read('target');
    const maybeStale = target === stale && Date.now() - expectedAt < 4000;
    if (maybeStale) checkSoon();
    if (translationReady(source, expected, target) && target !== sent && !maybeStale) {
      sent = target;
      chrome.runtime.sendMessage({ type: 'deepl-found', source: expected, text: target.replace(/\r\n?/g, '\n').trim() }).catch(() => {});
    }
  };
  // Checked a moment after the boxes stop changing. A hidden tab's repeating timers slow to once a minute after a
  // while, but a timer started by a change isn't slowed that much, so the page is watched for changes
  let checkTimer = null;
  const checkSoon = () => {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(check, 700);
  };
  const inBoxes = (node) => {
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    return !!el?.closest?.('[name=source], [name=target], d-textarea');
  };
  const watch = () => {
    new MutationObserver((mutations) => {
      if (mutations.some((m) => inBoxes(m.target))) checkSoon();
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['value'] });
    // In case a change is missed
    setInterval(check, 2000);
    checkSoon();
  };

  let reloadTimer = null;
  const expect = (text) => {
    expected = text;
    sent = '';
    stale = read('target');
    expectedAt = Date.now();
    clearTimeout(reloadTimer);
    // The app sent more text: put it in the box. If DeepL didn't take it, the page loads again with it
    if (norm(read('source')) !== norm(text)) write(text);
    checkSoon();
    reloadTimer = setTimeout(() => {
      if (expected === text && norm(read('source')) !== norm(text)) chrome.runtime.sendMessage({ type: 'deepl-reload', text }).catch(() => {});
    }, 2500);
  };

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'deepl-text' && typeof message.text === 'string') expect(message.text);
  });

  chrome.runtime.sendMessage({ type: 'deepl-tab-ready' }).then(
    (response) => {
      // null: a DeepL tab the user opened, left alone
      if (typeof response?.text !== 'string') return;
      // DeepL's page takes a moment to put the address's text in its box: only write it in if it doesn't
      let tries = 0;
      const start = () => {
        if (box('source') || ++tries > 20) {
          // The text came in the page's address; written in only if DeepL didn't take it from there
          if (response.text) {
            expected = response.text;
            setTimeout(() => {
              if (expected !== null && norm(read('source')) !== norm(expected)) write(expected);
            }, 1500);
          }
          watch();
        } else {
          setTimeout(start, 500);
        }
      };
      start();
    },
    () => {},
  );
})();

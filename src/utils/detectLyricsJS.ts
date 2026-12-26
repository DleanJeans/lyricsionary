// Script to detect if lyrics are present on a page without extracting them
// This is injected on page load to determine if the Get Lyrics button should be shown
export const _detectLyricsLogic = `
  const url = window.location.href;
  let hasLyrics = false;

  // Google
  if (url.includes('google.com')) {
    // An AI answer quotes LyricFind or Musixmatch: one block or a block per stanza, the lines broken by
    // <br>, followed by a "Source:" block that links to the provider
    const quotedStanzas = () => {
      const credits = document.querySelectorAll('a[href^="https://lyrics.lyricfind.com"], a[href^="https://www.musixmatch.com/pro"]');
      for (const credit of credits) {
        const last = credit.parentElement?.previousElementSibling;
        const stanzas = [];
        for (let el = last; el && el.className === last.className; el = el.previousElementSibling) stanzas.unshift(el);
        // An introduction above the lyrics has no line breaks
        while (stanzas.length && !stanzas[0].querySelector('br')) stanzas.shift();
        if (stanzas.reduce((n, el) => n + el.querySelectorAll('br').length, 0) >= 4) return stanzas;
      }
      return [];
    };
    // The lyrics panel, or the lyrics an AI answer quotes
    const checkGoogle = () =>
      document.querySelectorAll('div[data-lyricid] div[class][jsname]').length > 0 || quotedStanzas().length > 0;
    hasLyrics = checkGoogle();
    // An AI answer is written after the page loads
    if (!hasLyrics && window.location.pathname === '/search') {
      const observer = new MutationObserver(() => {
        if (checkGoogle()) {
          observer.disconnect();
          sendDetectionResult(true);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => observer.disconnect(), 10000);
    }
  }
  // Genius
  else if (url.includes('genius.com')) {
    const genius = document.querySelectorAll('[data-lyrics-container="true"]');
    hasLyrics = genius.length > 0;
  }
  // Musixmatch
  else if (url.includes('musixmatch.com')) {
    const checkMusixmatch = () => {
      // A translation page's lyrics may not match the selector below; its page data has them.
      // The data is stale after client-side navigation, so it only counts on the song it's for
      try {
        const nextData = window.__NEXT_DATA__;
        const trackVanityId = nextData.query.trackVanityId;
        if (trackVanityId && window.location.pathname.includes('/' + trackVanityId) && nextData.props.pageProps.data.trackInfo.data.lyrics.body) return true;
      } catch (e) {}
      const musix = document.querySelector('h2[style="color: var(--mxm-contentSecondary);"]:not([data-testid]) + div');
      return musix && musix.innerText && musix.innerText.length > 0;
    };
    hasLyrics = checkMusixmatch();
    if (!hasLyrics) {
      const observer = new MutationObserver(() => {
        if (checkMusixmatch()) {
          observer.disconnect();
          sendDetectionResult(true);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => observer.disconnect(), 5000);
    }
  }
  // SongLyrics.com
  else if (url.includes('songlyrics.com')) {
    const songLyricsEl = document.querySelector('#songLyricsDiv');
    hasLyrics = !!songLyricsEl;
  }
  // Lyrics.com (the host is matched whole, as "songlyrics.com" ends the same way)
  else if (/^https?:\\/\\/(www\\.)?lyrics\\.com\\//i.test(url)) {
    hasLyrics = !!document.querySelector('#lyric-body-text');
  }
  // LyricFind. Its song pages are /lyrics/<artist-song>; the page data is stale after client-side navigation
  else if (url.includes('lyrics.lyricfind.com')) {
    hasLyrics = /^\\/lyrics\\/./.test(window.location.pathname);
  }
  // Lyricsify
  else if (url.includes('lyricsify.com')) {
    hasLyrics = !!document.querySelector('#lyrics_display');
  }
  // Paroles-Musique: only a teaser shows until "Click to see full lyrics..." is tapped
  else if (url.includes('paroles-musique.com')) {
    const fullLyricsButton = () => document.querySelector('#lyrics div[id] button');
    const button = fullLyricsButton();
    hasLyrics = !!document.querySelector('#lyrics div[id]') && !button;
    if (button) {
      button.click();
      const observer = new MutationObserver(() => {
        if (document.querySelector('#lyrics div[id]') && !fullLyricsButton()) {
          observer.disconnect();
          sendDetectionResult(true);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => observer.disconnect(), 5000);
    }
  }
  // Letras: a translation page, with the original under each translated line
  else if (url.includes('letras.com') || url.includes('letras.mus.br')) {
    hasLyrics = !!document.querySelector('.lyric-translation .verse');
  }
  // LyricsTranslate: original lyrics, or a translation whose original can be toggled on
  else if (url.includes('lyricstranslate.com')) {
    hasLyrics = !!document.querySelector('#original-lyrics, #translation-body');
  }

  sendDetectionResult(hasLyrics);
`;

// Bootstrap: defines helpers and runs the logic
export const detectLyricsJS = `
  (function() {
    const sendDetectionResult = (hasLyrics) => {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'lyricsDetected', hasLyrics }));
    };
    try {
      (new Function('sendDetectionResult', ${JSON.stringify(_detectLyricsLogic)}))(sendDetectionResult);
    } catch (e) {
      // Silently fail detection - button won't show
    }
  })();
  true;
`;

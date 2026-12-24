// Runs on Google search pages. Only reads the page when the extension itself opened the tab for an IPA lookup
// from the Lyricsionary app (background.js knows which tab). Sends the IPA it finds, checking again while the
// AI overview loads
(() => {
  chrome.runtime.sendMessage({ type: 'ipa-tab-ready' }).then(
    (response) => {
      if (!response?.lookup) return;
      let tries = 0;
      const check = () => {
        const results = lyricsionaryFindIpa(document.body ? document.body.innerText : '');
        if (results.length > 0 || ++tries >= 15) {
          chrome.runtime.sendMessage({ type: 'ipa-found', results });
        } else {
          setTimeout(check, 1000);
        }
      };
      check();
    },
    () => {},
  );
})();

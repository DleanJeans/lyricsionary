// Unpacked installs only (Chrome, Edge, Brave): when the files in the extension's folder are a newer build than
// the one running (extension/update-mac.sh downloads it there), the extension reloads itself. A store install's
// files never change, so nothing happens there
const UPDATE_ALARM = 'lyricsionary-update-check';

// build.json as it is on disk now: extension files are read from the folder each time
async function buildOnDisk() {
  try {
    const response = await fetch(chrome.runtime.getURL('build.json'), {
      cache: 'no-store',
    });
    return (await response.json()).build || null;
  } catch (e) {
    // No build.json, or it's being replaced right now
    return null;
  }
}

async function reloadIfUpdated() {
  const build = await buildOnDisk();
  if (!build) return;
  const { loadedBuild, pendingImport, ipaLookups, deeplTabs } = await chrome.storage.session.get([
    'loadedBuild',
    'pendingImport',
    'ipaLookups',
    'deeplTabs',
  ]);
  // The first look after loading is the build that's running. A reload clears this storage
  if (!loadedBuild) {
    await chrome.storage.session.set({
      loadedBuild: build,
    });
    return;
  }
  if (build === loadedBuild) return;
  // Never in the middle of a song, IPA lookup or translation: the next check does it
  if (pendingImport || Object.keys(ipaLookups || {}).length) return;
  if (Object.values(deeplTabs || {}).some((entry) => entry.pending)) return;
  // The reloaded extension won't know its idle DeepL tabs any more, so they're closed
  for (const tabId of Object.keys(deeplTabs || {})) await chrome.tabs.remove(Number(tabId)).catch(() => {});
  chrome.runtime.reload();
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) reloadIfUpdated();
});
// Created only once: creating it again on every start of the service worker would keep pushing it back
chrome.alarms.get(UPDATE_ALARM).then((alarm) => {
  if (!alarm)
    chrome.alarms.create(UPDATE_ALARM, {
      periodInMinutes: 1,
    });
});
reloadIfUpdated();

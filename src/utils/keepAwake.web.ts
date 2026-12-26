type Lock = { release: () => Promise<void> };

/** Keeps the screen on until the returned function is called, where the browser can */
export function keepScreenOn(): () => void {
  let lock: Lock | null = null;
  let over = false;
  const ask = () => {
    const wakeLock = (navigator as { wakeLock?: { request: (type: 'screen') => Promise<Lock> } }).wakeLock;
    if (document.visibilityState !== 'visible') return;
    wakeLock?.request('screen').then(
      (got) => {
        if (over) void got.release();
        else lock = got;
      },
      () => {},
    );
  };
  // The browser lets go of it whenever the page is hidden
  document.addEventListener('visibilitychange', ask);
  ask();
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release().catch(() => {});
  };
}

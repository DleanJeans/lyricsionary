/** Web has no expo-updates: a new deploy shows up as a different bundle script in index.html */
export function bundleSrcs(html: string): string[] {
  // Only the app's own: scripts it adds while running (Google sign-in's) would always count as a new deploy
  return Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/g), (m) => m[1]).filter((src) => !/^(https?:)?\/\//.test(src)).sort();
}

export function hasNewBundle(currentHtml: string, latestHtml: string): boolean {
  const latest = bundleSrcs(latestHtml);
  return latest.length > 0 && latest.join('|') !== bundleSrcs(currentHtml).join('|');
}

/** Fetches the deployed index.html and tells whether it differs from the running page */
export async function isWebUpdateAvailable(): Promise<boolean> {
  const scripts = Array.from(document.querySelectorAll('script[src]'), (s) => s.getAttribute('src'));
  const current = scripts.map((src) => `<script src="${src}">`).join('');
  const res = await fetch(`${window.location.origin}/?_=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return hasNewBundle(current, await res.text());
}

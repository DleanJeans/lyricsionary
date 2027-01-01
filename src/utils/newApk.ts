/** A preview APK published on GitHub (the Build Preview APK job in .github/workflows/eas.yml) */
export type ApkRelease = { name: string; url: string; publishedAt: Date };

export const RELEASES_URL = 'https://api.github.com/repos/DleanJeans/lyricsionary/releases?per_page=50';

/** Release names are lyricsionary-dev-preview-<time>.zip; the same list has the browser extension's and the emulator test's */
export const APK_RELEASE_PREFIX = 'lyricsionary-dev-preview-';

type GithubRelease = { name?: string; html_url?: string; published_at?: string; draft?: boolean };

/** The newest APK release, or null */
export function pickLatestApk(releases: GithubRelease[]): ApkRelease | null {
  let best: ApkRelease | null = null;
  for (const release of releases) {
    const name = release.name ?? '';
    const publishedAt = new Date(release.published_at ?? '');
    if (release.draft || !release.html_url || !name.startsWith(APK_RELEASE_PREFIX) || Number.isNaN(publishedAt.getTime())) continue;
    if (!best || publishedAt > best.publishedAt) best = { name, url: release.html_url, publishedAt };
  }
  return best;
}

/** APKs are only built for native changes, so one published after the app was installed needs installing */
export function isNewerThanInstall(release: ApkRelease, installedAt: Date | null): boolean {
  return installedAt != null && release.publishedAt.getTime() > installedAt.getTime();
}

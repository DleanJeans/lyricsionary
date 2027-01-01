import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

// LYR-371: on web the Spotify playing bar is in the sidebar, above Check updates and Reload
describe('the web sidebar holds the Spotify playing bar', () => {
  it.each(['navigation/CustomTabBar.tsx', 'navigation/DrawerContent.tsx'])('%s draws it above the update buttons', (file) => {
    const src = read(file);
    const bar = src.indexOf('<SidebarSpotify');
    expect(bar).toBeGreaterThan(-1);
    expect(src.indexOf('<VersionInfo')).toBeGreaterThan(bar);
  });

  it('is web only there, and phone only above the songs and in Learn', () => {
    expect(read('components/SidebarSpotify.tsx')).toContain("if (Platform.OS !== 'web') return null;");
    expect(read('screens/SongsScreen.tsx')).toMatch(/Platform\.OS !== 'web' && \(\s*<SpotifyNowPlaying/);
    expect(read('screens/LearnScreen.tsx')).toContain("Platform.OS !== 'web' && namesHidden && musicOn");
  });

  it('shows the Library card there, wrapping when the sidebar is narrow (LYR-647)', () => {
    const bar = read('components/SpotifyNowPlaying.tsx');
    expect(bar).toContain('const asCard = card || inSidebar;');
    expect(bar).toContain('inSidebar={inSidebar}');
    const card = read('components/NowPlayingCard.tsx');
    expect(card).toContain('[styles.row, styles.wraps]');
    expect(card).toContain("wraps: { flexWrap: 'wrap', justifyContent: 'center' }");
  });

  it('says Open on web and phones alike (LYR-632)', () => {
    expect(read('components/SpotifyNowPlaying.tsx')).toContain("saved ? 'Open' : 'Get lyrics'");
  });
});

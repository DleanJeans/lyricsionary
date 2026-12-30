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

  it('puts the song and the artist on their own lines, the artist in gray', () => {
    const src = read('components/SpotifyNowPlaying.tsx');
    expect(src).toMatch(/\{playback\.trackName\}<\/Text>\s*<Text style=\{styles\.sidebarArtist\}>\{playback\.artists\}/);
    expect(src).toContain("sidebarArtist: { fontSize: 13, color: Colors.textSecondary }");
  });

  it('puts Open / Get lyrics beside the heading when it fits, else centered at the bottom', () => {
    const src = read('components/SpotifyNowPlaying.tsx');
    expect(src).toContain('widths.title + HEAD_GAP + widths.action <= widths.row');
    expect(src).toMatch(/\{beside && measuredAction\}[\s\S]*\{!beside && <View style=\{styles\.sidebarAction\}>/);
    expect(src).toContain("sidebarAction: { alignSelf: 'center' }");
  });

  it('says Open on web and phones alike (LYR-632)', () => {
    expect(read('components/SpotifyNowPlaying.tsx')).toContain("saved ? 'Open' : 'Get lyrics'");
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', 'src', 'components', f), 'utf8');

describe('Spotify song/artist lines scroll instead of truncating', () => {
  it('the Playing on Spotify banner uses MarqueeRow, not numberOfLines', () => {
    const src = read('SpotifyNowPlaying.tsx');
    expect(src).toContain('<MarqueeRow');
    expect(src).not.toMatch(/styles\.track\}\s+numberOfLines/);
  });
  it('playlist track rows use MarqueeRow for name and artists', () => {
    const src = read('SpotifyPlaylists.tsx');
    expect(src).toContain("import MarqueeRow from './MarqueeRow'");
    expect(src).not.toMatch(/\{item\.artists\}<\/Text>[\s\S]{0,0}numberOfLines/);
    expect(src).not.toContain('numberOfLines={1}>{item.artists}');
  });
});

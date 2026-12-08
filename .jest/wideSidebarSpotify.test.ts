// @ts-nocheck
import fs from 'fs';
import path from 'path';

// Wide screens (web on desktop) have no drawer, so the Spotify card (sign-in and the Song mode toggle)
// must sit in the left sidebar too, or Song mode can't be turned on there
describe('wide sidebar', () => {
  it('has the Spotify card', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/navigation/CustomTabBar.tsx'), 'utf8');
    const wide = src.slice(src.indexOf('if (isWide)'), src.indexOf('Narrow: bottom bar'));
    expect(wide).toMatch(/<SpotifyConnect \/>/);
  });
});

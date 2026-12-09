import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../src/components/SpotifyConnect.tsx'), 'utf8');

describe('Spotify sidebar rows', () => {
  it('gives every row the same fixed height, tall enough for the toggle', () => {
    const row = Number(/SPOTIFY_ROW_HEIGHT = (\d+)/.exec(src)?.[1]);
    const toggle = Number(/SPOTIFY_TOGGLE_SIZE = (\d+)/.exec(src)?.[1]);
    expect(row).toBeGreaterThanOrEqual(toggle);
    expect(src).toContain('height: SPOTIFY_ROW_HEIGHT');
  });
});

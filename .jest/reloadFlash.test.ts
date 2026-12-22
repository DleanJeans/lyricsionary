import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

// LYR-250: a reload flashed white, on web before the script loaded and on Android behind expo-updates' reload screen
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []
  );

describe('no white flash on reload', () => {
  it('paints the web page dark before the app script runs', () => {
    const html = readFileSync('public/index.html', 'utf8');
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
    expect(html).toMatch(/html,\s*body \{[^}]*background-color: #0f0f1a;/);
    expect(html).toContain('<div id="root"></div>');
  });
  it('gives every app reload the dark reload screen', () => {
    const bare = [...files('src'), 'App.tsx'].filter((f) => /\.reloadAsync\(\s*\)/.test(readFileSync(f, 'utf8')));
    expect(bare).toEqual([]);
  });
});

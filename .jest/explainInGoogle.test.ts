export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

const screen = fs.readFileSync(path.join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');

describe('Explain in Google first press', () => {
  it('keeps the explain query when the source effect reruns after switching to the Google tab', () => {
    expect(screen).toMatch(/explainUrlRef\.current = url;\s+setLookupSource\('google'\);/);
    expect(screen).toMatch(/source === 'google'\s+\? \(explainUrlRef\.current \? explainUrlRef\.current :/);
  });

  it('drops the explain query when a tab or a new word is chosen', () => {
    const clears = screen.match(/explainUrlRef\.current = '';/g) ?? [];
    expect(clears.length).toBeGreaterThanOrEqual(4);
  });
});

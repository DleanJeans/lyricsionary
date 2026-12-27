import { explainInGoogleQuery, explainInGoogleTabUrl } from '../src/utils/explainInGoogleUrl';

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

describe('Explain in Google query and tab', () => {
  it('asks what the word means in the quoted sentence', () => {
    expect(explainInGoogleQuery('Herz', 'German', 'Mein Herz brennt')).toBe('What does Herz mean in this German sentence "Mein Herz brennt"?');
  });

  it('uses a normal search URL without the iframe flag', () => {
    const url = explainInGoogleTabUrl('Herz', 'German', 'Mein Herz brennt');
    expect(url.startsWith('https://www.google.com/search?q=')).toBe(true);
    expect(url).not.toContain('igu=1');
  });

  it('opens a new browser tab on web', () => {
    expect(screen).toMatch(/window\.open\(explainInGoogleTabUrl\(displayWord, language, line\), '_blank', 'noopener'\)/);
  });
});

describe('Open in new tab on web', () => {
  it('goes back a page in the frame afterwards, when there is one', () => {
    expect(screen).toMatch(/'_blank', 'noopener'\);\s*\/\/[^\n]*\n\s*if \(canGoBackInWebView\) handleWebViewGoBack\(\);/);
  });

  it('labels the action and opens a browser tab on web', () => {
    expect(screen).toContain("isWebApp ? 'Open in new tab' : 'Open in Web tab'");
    expect(screen).toMatch(/window\.open\(shownUrl\.replace\('igu=1&', ''\), '_blank', 'noopener'\)/);
  });
});

import { readFileSync } from 'node:fs';
import { lyricsSearchQuery, lyricsSearchUrl } from '../src/utils/lyricsSearchUrl';

describe('Editor Google Search for lyrics (LYR-182)', () => {
  it('builds the query from song, artist and the romanized tab', () => {
    expect(lyricsSearchQuery('Dernière danse', 'Indila')).toBe('Dernière danse Indila lyrics');
    expect(lyricsSearchQuery(' Gangnam Style ', 'PSY', true)).toBe('Gangnam Style PSY romanized lyrics');
    expect(lyricsSearchQuery('Song', '')).toBe('Song lyrics');
  });

  it('new tabs get a plain Google search, the Web screen the framed one', () => {
    expect(lyricsSearchUrl('a b lyrics', true)).toBe('https://www.google.com/search?q=a%20b%20lyrics');
    expect(lyricsSearchUrl('a b lyrics', false)).toBe('https://www.google.com/search?igu=1&q=a%20b%20lyrics');
  });

  it('Editor uses the new tab on web instead of the Web screen', () => {
    const src = readFileSync('src/screens/EditorScreen.tsx', 'utf8');
    const handler = src.slice(src.indexOf('const handleGoogleSearch'), src.indexOf('const handleGoogleSearch') + 700);
    expect(handler).toContain('const url = lyricsSearchUrl(query, !HAS_WEB_TAB);');
    expect(handler).toContain('openWebPage(navigation, url, setWebUrl);');
  });

  it('asks the extension to read the new tab for the original only', () => {
    const src = readFileSync('src/screens/EditorScreen.tsx', 'utf8');
    expect(src).toMatch(/if \(!HAS_WEB_TAB && activeTab === 0\) \{\s+lyricsRequestRef\.current = [^\n]+\s+askExtensionToRead\(url\);/);
    expect(src).toContain('if (!HAS_WEB_TAB) askExtensionToRead(url);');
  });
});

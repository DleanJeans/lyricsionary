export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const editor = readFileSync(join(__dirname, '../src/screens/EditorScreen.tsx'), 'utf8');
const header = readFileSync(join(__dirname, '../src/components/SongMetadataHeader.tsx'), 'utf8');

describe('wide Editor header (LYR-76)', () => {
  it('lays the song, artist and language boxes side by side', () => {
    expect(editor).toMatch(/<SongMetadataHeader[^>]*\binline\b/);
    expect(editor).toMatch(/wideTitleEditing: \{[^}]*flexDirection: 'row'/);
    expect(header).toMatch(/inputRowInline: \{[^}]*flex: 1[^}]*marginBottom: 0/);
  });

  it('puts the Google Search link in a row under the boxes', () => {
    const top = editor.indexOf('styles.wideHeaderTop');
    const links = editor.indexOf('styles.wideLinks');
    const source = editor.indexOf('styles.wideSourceUrl', links);
    expect(top).toBeGreaterThan(-1);
    expect(links).toBeGreaterThan(top);
    expect(source).toBeGreaterThan(links);
  });
});

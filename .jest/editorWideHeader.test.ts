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
    expect(header).toMatch(/inputRowInline: \{[^}]*marginBottom: 0/);
  });

  it('puts the Google Search link in a row under the boxes', () => {
    const top = editor.indexOf('styles.wideHeaderTop');
    const links = editor.indexOf('styles.wideLinks');
    const source = editor.indexOf('&& sourceLink}', links);
    expect(top).toBeGreaterThan(-1);
    expect(links).toBeGreaterThan(top);
    expect(source).toBeGreaterThan(links);
  });
});

import { hasSongTitle } from '../src/utils/songTitle';

describe('boxes stay open when empty', () => {
  it('collapses only when there is a name, artist or language', () => {
    expect(hasSongTitle('', '  ', [])).toBe(false);
    expect(hasSongTitle('Zu wenig', '', [])).toBe(true);
    expect(hasSongTitle('', 'Liebestrunken', [])).toBe(true);
    expect(hasSongTitle('', '', ['German'])).toBe(true);
  });
  it('the Editor derives the open state from it', () => {
    expect(editor).toMatch(/hasSongTitle\(songName, artistName, originalLanguages\)/);
  });
});

describe('wide header buttons', () => {
  it('Google Search is a compact chip, not a full-width bar', () => {
    expect(editor).toMatch(/wideChip: \{[^}]*height: 36/);
    expect(editor).toContain('Search lyrics on Google');
  });
  it('New sits at the right end after a divider', () => {
    const actions = editor.indexOf('styles.wideActions');
    const divider = editor.indexOf('styles.wideDivider', actions);
    const newBtn = editor.indexOf('styles.wideNew}', divider);
    expect(divider).toBeGreaterThan(actions);
    expect(newBtn).toBeGreaterThan(divider);
  });
});

describe('wide header fits its text', () => {
  it('song and artist boxes size to their text instead of clipping', () => {
    expect(header).toMatch(/function AutoWidthInput/);
    expect(header).toMatch(/inline \? \(\s*<AutoWidthInput value=\{songName\}/);
    expect(header).toMatch(/inline \? \(\s*<AutoWidthInput value=\{artistName\}/);
    expect(header).toMatch(/inputRowInline: \{[^}]*flexGrow: 0/);
  });
  it('the buttons are pushed to the right and the link is not cut with an ellipsis', () => {
    expect(editor).toMatch(/<View style=\{\{ flex: 1 \}\} \/>\s*<TouchableOpacity style=\{styles\.addTab\}/);
    const links = editor.slice(editor.indexOf('styles.wideLinks}'), editor.indexOf('styles.wideLinks}') + 2500);
    expect(links).toContain('sourceLink');
    expect(editor).toContain('<Text style={styles.sourceLinkText}>');
  });
});

describe('versions of the original', () => {
  it('phone and wide show the same chips, the first called "Original" (LYR-347)', () => {
    const chips = readFileSync('src/components/OriginalVersions.tsx', 'utf8');
    expect(editor.match(/\{versionChips\}/g)).toHaveLength(2);
    expect(editor).not.toContain("'Main'");
    expect(chips).toMatch(/k === 0 \? 'Original'/);
    expect(chips).toContain('Add version');
    expect(editor).not.toContain('Add original</Text>');
  });
});

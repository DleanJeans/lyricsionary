// @ts-nocheck
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { FLAG_FONT, IPA_FONT, noFocusOutlineCss, phoneFlag, splitFlags, withFlagFont } from '../src/utils/flagFont';
import { LANGUAGES } from '../src/constants/languages';

/** The font's table names and the code points its character map has */
function readFlagFont(file: string) {
  const data = readFileSync(file);
  const tables: string[] = [];
  const mapped: [number, number][] = [];
  const nameIds: number[] = [];
  for (let i = 0; i < data.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    const tag = data.toString('latin1', at, at + 4);
    tables.push(tag);
    if (tag === 'name') {
      const name = data.readUInt32BE(at + 8);
      for (let j = 0; j < data.readUInt16BE(name + 2); j++) nameIds.push(data.readUInt16BE(name + 6 + j * 12 + 6));
    }
    if (tag !== 'cmap') continue;
    const cmap = data.readUInt32BE(at + 8);
    for (let j = 0; j < data.readUInt16BE(cmap + 2); j++) {
      const sub = cmap + data.readUInt32BE(cmap + 8 + j * 8);
      // Format 12: groups of code points, the only one with emoji
      if (data.readUInt16BE(sub) !== 12) continue;
      for (let g = 0; g < data.readUInt32BE(sub + 12); g++) mapped.push([data.readUInt32BE(sub + 16 + g * 12), data.readUInt32BE(sub + 20 + g * 12)]);
    }
  }
  return { tables, nameIds, has: (code: number) => mapped.some(([from, to]) => code >= from && code <= to) };
}

describe('flag font (one set of flags on every platform)', () => {
  it('adds the flag font after the app font, once', () => {
    expect(withFlagFont('GoogleSans')).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(withFlagFont('GoogleSans'))).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(undefined)).toContain('GoogleSans');
  });
  it('cuts text at each flag, for the phone to draw it with the flag font (LYR-657)', () => {
    expect(splitFlags('🇫🇷 391 due')).toEqual(['', '🇫🇷', ' 391 due']);
    expect(splitFlags('🇫🇷🇩🇪 Book')).toEqual(['', '🇫🇷', '', '🇩🇪', ' Book']);
    expect(splitFlags('🏴󠁧󠁢󠁷󠁬󠁳󠁿 Welsh')?.[1]).toBe('🏴󠁧󠁢󠁷󠁬󠁳󠁿');
    // No flag: left alone, other emoji too
    expect(splitFlags('a word 🌐 🏛️ 🎵')).toBeNull();
  });
  it("swaps a flag for the font's own code point on phones, which draw flag emoji their own way", () => {
    const font = readFlagFont('assets/fonts/Flags.ttf');
    // a is 0, z is 25: de is 3 * 26 + 4
    expect(phoneFlag('🇩🇪').charCodeAt(0)).toBe(0xe000 + 3 * 26 + 4);
    expect(phoneFlag('🏴󠁧󠁢󠁷󠁬󠁳󠁿').charCodeAt(0)).toBe(0xe000 + 676 + 2);
    for (const flag of ['🇬🇧', '🇵🇹', '🇩🇪', '🏴󠁧󠁢󠁷󠁬󠁳󠁿']) expect(font.has(phoneFlag(flag).charCodeAt(0)), flag).toBe(true);
    expect(readFileSync('src/components/Text.tsx', 'utf8')).toContain('{phoneFlag(part)}');
  });
  it('has a glyph for the flag of every language that has one', () => {
    const font = readFlagFont('assets/fonts/Flags.ttf');
    for (const { name, flag } of LANGUAGES) {
      const codes = [...flag].map((c) => c.codePointAt(0));
      if (splitFlags(flag)) for (const code of codes) expect(font.has(code), name).toBe(true);
    }
    // Color layers (COLR), drawn by Android, iOS and browsers alike
    expect(font.tables).toEqual(expect.arrayContaining(['COLR', 'CPAL', 'GSUB']));
  });
  it('is registered as the flag font by App.tsx, on every platform', () => {
    expect(readFileSync('App.tsx', 'utf8')).toContain(`'${FLAG_FONT}': require('./assets/fonts/Flags.ttf')`);
  });
  it('names every font for iPhones, which refuse one without a PostScript name (LYR-665)', () => {
    const files = [...readFileSync('App.tsx', 'utf8').matchAll(/require\('\.\/(assets\/fonts\/[^']+)'\)/g)].map((m) => m[1]);
    expect(files).toContain('assets/fonts/Flags.ttf');
    for (const file of files) expect(readFlagFont(file).nameIds, file).toContain(6);
  });
  it('gets a new name with each new font file, or an iPhone keeps drawing the old one after an in-app restart (LYR-665)', () => {
    // Changed the font? Raise the number in FLAG_FONT, App.tsx and scripts/flag-font.py, then update both lines
    expect(FLAG_FONT).toBe('Lyricsionary Flags 2');
    expect(createHash('sha256').update(readFileSync('assets/fonts/Flags.ttf')).digest('hex')).toBe('535a21c8c1f95db8d2d4181cc02db137caa19d40dd8c7960ad3dc6b81f19c407');
    expect(readFileSync('scripts/flag-font.py', 'utf8')).toContain(`FAMILY = '${FLAG_FONT}'`);
  });
  it('IPA fallback font keeps Basic Latin too (a lone subset of marks leaves a box after t)', () => {
    // 115 KB with Basic Latin + IPA; the marks-only subset was 76 KB
    expect(readFileSync('assets/fonts/IpaFallback.ttf').length).toBeGreaterThan(100000);
  });
  it('names the IPA fallback font App.tsx registers', () => {
    expect(readFileSync('App.tsx', 'utf8')).toContain(`'${IPA_FONT}': require('./assets/fonts/IpaFallback.ttf')`);
  });
  it('removes the focus outline on inputs and textareas', () => {
    const css = noFocusOutlineCss();
    expect(css).toContain('input:focus');
    expect(css).toContain('textarea:focus');
    expect(css).toContain('outline:none');
  });
});

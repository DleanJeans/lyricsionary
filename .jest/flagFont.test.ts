// @ts-nocheck
import { readFileSync } from 'fs';
import { FLAG_FONT, IPA_FONT, noFocusOutlineCss, splitFlags, withFlagFont } from '../src/utils/flagFont';
import { LANGUAGES } from '../src/constants/languages';

/** The font's table names and the code points its character map has */
function readFlagFont(file: string) {
  const data = readFileSync(file);
  const tables: string[] = [];
  const mapped: [number, number][] = [];
  for (let i = 0; i < data.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    const tag = data.toString('latin1', at, at + 4);
    tables.push(tag);
    if (tag !== 'cmap') continue;
    const cmap = data.readUInt32BE(at + 8);
    for (let j = 0; j < data.readUInt16BE(cmap + 2); j++) {
      const sub = cmap + data.readUInt32BE(cmap + 8 + j * 8);
      // Format 12: groups of code points, the only one with emoji
      if (data.readUInt16BE(sub) !== 12) continue;
      for (let g = 0; g < data.readUInt32BE(sub + 12); g++) mapped.push([data.readUInt32BE(sub + 16 + g * 12), data.readUInt32BE(sub + 20 + g * 12)]);
    }
  }
  return { tables, has: (code: number) => mapped.some(([from, to]) => code >= from && code <= to) };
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

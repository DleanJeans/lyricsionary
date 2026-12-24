// @ts-nocheck
import { readFileSync } from 'fs';
import { FLAG_FONT, IPA_FONT, flagFontCss, noFocusOutlineCss, withFlagFont } from '../src/utils/flagFont';

describe('flag font (Chrome shows flags as letters without it)', () => {
  it('adds the flag font after the app font, once', () => {
    expect(withFlagFont('GoogleSans')).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(withFlagFont('GoogleSans'))).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(undefined)).toContain('GoogleSans');
  });
  it('only covers regional-indicator flag code points', () => {
    expect(flagFontCss()).toContain('unicode-range:U+1F1E6-1F1FF');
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

import { FLAG_FONT, flagFontCss, withFlagFont } from '../src/utils/flagFont';

describe('flag font (Chrome shows flags as letters without it)', () => {
  it('adds the flag font after the app font, once', () => {
    expect(withFlagFont('GoogleSans')).toBe(`GoogleSans, "${FLAG_FONT}"`);
    expect(withFlagFont(withFlagFont('GoogleSans'))).toBe(`GoogleSans, "${FLAG_FONT}"`);
    expect(withFlagFont(undefined)).toContain('GoogleSans');
  });
  it('only covers regional-indicator flag code points', () => {
    expect(flagFontCss()).toContain('unicode-range:U+1F1E6-1F1FF');
  });
});

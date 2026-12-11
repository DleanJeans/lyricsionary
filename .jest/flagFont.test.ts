import { FLAG_FONT, IPA_FONT, flagFontCss, ipaFontCss, noFocusOutlineCss, withFlagFont } from '../src/utils/flagFont';

describe('flag font (Chrome shows flags as letters without it)', () => {
  it('adds the flag font after the app font, once', () => {
    expect(withFlagFont('GoogleSans')).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(withFlagFont('GoogleSans'))).toBe(`GoogleSans, "${IPA_FONT}", "${FLAG_FONT}"`);
    expect(withFlagFont(undefined)).toContain('GoogleSans');
  });
  it('only covers regional-indicator flag code points', () => {
    expect(flagFontCss()).toContain('unicode-range:U+1F1E6-1F1FF');
  });
  it('loads an IPA fallback for IPA extensions, the tie bar and stress marks', () => {
    const css = ipaFontCss('/ipa.woff2');
    expect(css).toContain('U+0250-02FF');
    expect(css).toContain('U+0300-036F');
    expect(css).toContain('url("/ipa.woff2")');
    expect(ipaFontCss(undefined)).toBe('');
  });
  it('removes the focus outline on inputs and textareas', () => {
    const css = noFocusOutlineCss();
    expect(css).toContain('input:focus');
    expect(css).toContain('textarea:focus');
    expect(css).toContain('outline:none');
  });
});

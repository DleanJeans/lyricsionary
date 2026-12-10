import { darkWebViewProps, isGoogleUrl } from '../src/utils/darkWeb';

describe('isGoogleUrl', () => {
  it('matches Google search and its country domains', () => {
    expect(isGoogleUrl('https://www.google.com/search?q=hallo')).toBe(true);
    expect(isGoogleUrl('https://google.co.uk/search?q=x')).toBe(true);
  });
  it('ignores other sites and look-alikes', () => {
    expect(isGoogleUrl('https://en.wiktionary.org/wiki/hallo')).toBe(false);
    expect(isGoogleUrl('https://notgoogle.com/')).toBe(false);
    expect(isGoogleUrl('https://google.com.evil.io/')).toBe(false);
    expect(isGoogleUrl('not a url')).toBe(false);
    expect(isGoogleUrl(undefined)).toBe(false);
  });
});

describe('darkWebViewProps', () => {
  it('always gives a dark backdrop and darkens only Google', () => {
    expect(darkWebViewProps('https://www.google.com/').forceDarkOn).toBe(true);
    expect(darkWebViewProps('https://genius.com/x').forceDarkOn).toBe(false);
    expect(darkWebViewProps('https://genius.com/x').backgroundColor).toBe('#0F0F1A');
  });
});

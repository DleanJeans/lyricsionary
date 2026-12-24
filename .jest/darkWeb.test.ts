import { webFrameDarkFilter, isWiktionaryUrl, darkWebViewProps, GOOGLE_DARK_JS, isGoogleUrl } from '../src/utils/darkWeb';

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

describe('GOOGLE_DARK_JS', () => {
  const run = (hostname: string, prefersDark: boolean) => {
    const appended: any[] = [];
    const doc = {
      createElement: () => ({ textContent: '' }),
      head: { appendChild: (el: any) => appended.push(el) },
      documentElement: { appendChild: (el: any) => appended.push(el) },
    };
    new Function('location', 'document', 'window', GOOGLE_DARK_JS)(
      { hostname },
      doc,
      { matchMedia: () => ({ matches: prefersDark }) },
    );
    return appended;
  };

  it('inverts Google when the page loads light', () => {
    const [style] = run('www.google.com', false);
    expect(style.textContent).toContain('invert(1)');
  });
  it('leaves Google alone when it already serves dark', () => {
    expect(run('www.google.com', true)).toHaveLength(0);
  });
  it('leaves other sites alone', () => {
    expect(run('genius.com', false)).toHaveLength(0);
    expect(run('notgoogle.com', false)).toHaveLength(0);
  });
});

describe('webFrameDarkFilter', () => {
  it('darkens Google frames on web, which always load white in an iframe', () => {
    expect(webFrameDarkFilter('https://www.google.com/search?igu=1&q=English+define+hallo')).toContain('invert');
    expect(webFrameDarkFilter('https://www.google.de/search?igu=1&q=x')).toContain('invert');
    expect(webFrameDarkFilter('https://google.com.evil.io/search?q=x')).toBeUndefined();
  });
  it('darkens Wiktionary frames on web and leaves other sites alone', () => {
    expect(isWiktionaryUrl('https://en.m.wiktionary.org/wiki/Liebe?minervanightmode=1')).toBe(true);
    expect(isWiktionaryUrl('https://wiktionary.org.evil.io/')).toBe(false);
    expect(webFrameDarkFilter('https://en.wiktionary.org/wiki/Liebe')).toContain('invert');
    expect(webFrameDarkFilter('https://genius.com/x')).toBeUndefined();
    expect(webFrameDarkFilter(undefined)).toBeUndefined();
  });
});

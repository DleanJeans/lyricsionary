import { hasNewBundle } from '../src/utils/webUpdate';

const page = (src: string) => `<html><body><script src="${src}" defer></script></body></html>`;

describe('hasNewBundle', () => {
  it('is false for the same bundle', () => {
    expect(hasNewBundle(page('/_expo/static/js/web/entry-aaa.js'), page('/_expo/static/js/web/entry-aaa.js'))).toBe(false);
  });
  it('is true when the bundle hash changed', () => {
    expect(hasNewBundle(page('/_expo/static/js/web/entry-aaa.js'), page('/_expo/static/js/web/entry-bbb.js'))).toBe(true);
  });
  it('is false when the fetched page has no scripts', () => {
    expect(hasNewBundle(page('/a.js'), '<html>offline</html>')).toBe(false);
  });
});

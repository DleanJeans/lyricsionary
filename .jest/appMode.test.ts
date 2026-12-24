import { webAddressKeepsTab } from '../src/utils/appMode';

describe('webAddressKeepsTab (LYR-222)', () => {
  it('keeps a reload on the reader and the other mode screens', () => {
    expect(webAddressKeepsTab('/read')).toBe(true);
    expect(webAddressKeepsTab('/read/abc')).toBe(true);
    expect(webAddressKeepsTab('/books/')).toBe(true);
    expect(webAddressKeepsTab('/learn/song1/x')).toBe(true);
  });
  it('does not for home, bare Learn or native', () => {
    expect(webAddressKeepsTab('')).toBe(false);
    expect(webAddressKeepsTab('/')).toBe(false);
    expect(webAddressKeepsTab('/learn')).toBe(false);
    expect(webAddressKeepsTab(undefined)).toBe(false);
  });
});

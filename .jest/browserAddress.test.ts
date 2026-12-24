import { readFileSync } from 'fs';
import { loadableAddress, shownAddress } from '../src/utils/browserAddress';

describe('browser header address', () => {
  it('leaves out the parameters the app adds', () => {
    expect(shownAddress('https://en.m.wiktionary.org/wiki/teste?minervanightmode=1#Portuguese'))
      .toBe('https://en.m.wiktionary.org/wiki/teste#Portuguese');
    expect(shownAddress('https://www.google.com/search?igu=1&q=teste')).toBe('https://www.google.com/search?q=teste');
  });

  it('puts them back and adds a scheme to a typed address', () => {
    expect(loadableAddress(' en.m.wiktionary.org/wiki/casa#Portuguese '))
      .toBe('https://en.m.wiktionary.org/wiki/casa?minervanightmode=1#Portuguese');
    expect(loadableAddress('https://www.google.com/search?q=casa')).toBe('https://www.google.com/search?igu=1&q=casa');
    expect(loadableAddress('example.com/a')).toBe('https://example.com/a');
    expect(loadableAddress('  ')).toBe('');
  });

  it('is what both browser headers use', () => {
    for (const screen of ['WordLookupScreen', 'WebScreen']) {
      expect(readFileSync(`src/screens/${screen}.tsx`, 'utf8')).toContain('<BrowserTitle');
    }
  });
});

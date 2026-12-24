import { readFileSync } from 'fs';

// The flag is worked out while Word Details renders, so what it reads must be declared above it, or the
// screen crashes on open with "Cannot access before initialization"
describe('Word Details flag', () => {
  it('is worked out after the word, language and native page it reads', () => {
    const source = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    const flag = source.indexOf('const flag = flagFor(');
    expect(flag).toBeGreaterThan(-1);
    for (const declaration of ['const [language, setLanguage]', 'const wiktionaryWord =', 'const nativeUrl =']) {
      expect(source.indexOf(declaration)).toBeGreaterThan(-1);
      expect(source.indexOf(declaration)).toBeLessThan(flag);
    }
  });
});

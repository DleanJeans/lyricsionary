import { hasLanguage, isLanguage } from '../src/languages';
import { isGermanLanguage } from '../src/languages/german';

declare const require: (id: string) => any;
const { readdirSync, readFileSync, statSync } = require('fs');
const { join } = require('path');

describe('isLanguage', () => {
  it('takes a name or a code, in any case, with or without a region', () => {
    for (const language of ['German', 'german', 'de', 'DE', 'de-AT', 'de_CH', ' German ']) {
      expect(isLanguage(language, 'German')).toBe(true);
    }
  });

  it('is false for other languages and for none', () => {
    expect(isLanguage('French', 'German')).toBe(false);
    expect(isLanguage('', 'German')).toBe(false);
    expect(isLanguage(undefined, 'German')).toBe(false);
  });
});

describe('hasLanguage', () => {
  it('is true when any of the languages is the named one', () => {
    expect(hasLanguage(['fr', 'de'], 'German')).toBe(true);
    expect(hasLanguage(['fr', 'it'], 'German')).toBe(false);
    expect(hasLanguage(undefined, 'German')).toBe(false);
  });
});

describe('isGermanLanguage', () => {
  it('counts a regional German code as German', () => {
    expect(isGermanLanguage(['de-AT'])).toBe(true);
    expect(isGermanLanguage(['Swiss German'])).toBe(false);
  });
});

describe('German rules live in src/languages/german', () => {
  it('loads the German IPA rules before Wiktionary without losing either', async () => {
    jest.resetModules();
    const ipa = await import('../src/languages/german/ipa');
    const wiktionary = await import('../src/utils/wiktionary');
    expect(ipa.participleIpa('gewartet', 'warten', '/ˈvaʁtn̩/')).toBe('/ɡəˈvaʁtət/');
    expect(typeof wiktionary.getWiktionaryPronunciation).toBe('function');
  });

  it('has no German check written out by hand outside it', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name: string) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
      });
    const root = 'src';
    const offenders = files(root)
      .filter((path) => !path.includes(join('src', 'languages')) && !path.includes(join('src', 'data')))
      .filter((path) => /\[\s*'german',\s*'de'\s*\]|'german'\)|=== 'german'|!== 'german'/.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

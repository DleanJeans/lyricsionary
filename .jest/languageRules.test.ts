import { hasLanguage, isLanguage } from '../src/languages';
import { isGermanLanguage } from '../src/languages/german';
import { isKoreanLanguage } from '../src/languages/korean';
import { isPortugueseLanguage } from '../src/languages/portuguese';
import { getRomanceBaseWord, isElidingLanguage } from '../src/languages/romance';
import { isStressLanguage } from '../src/languages/russian';
import { isChineseLanguage } from '../src/languages/chinese';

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

describe('each language check takes a name, a code or a regional code', () => {
  it('works for every language with rules of its own', () => {
    expect(isKoreanLanguage(['ko-KR'])).toBe(true);
    expect(isPortugueseLanguage('pt-BR')).toBe(true);
    expect(isElidingLanguage('fr-CA')).toBe(true);
    expect(isElidingLanguage('Italian')).toBe(true);
    expect(isElidingLanguage('Spanish')).toBe(false);
    expect(isStressLanguage(['uk'])).toBe(true);
    expect(isStressLanguage(['be'])).toBe(true);
    expect(isStressLanguage(['Polish'])).toBe(false);
    expect(isChineseLanguage('Cantonese')).toBe(true);
    expect(getRomanceBaseWord('dímelo', ['es-MX'])).toBe('di');
    expect(getRomanceBaseWord('amo-te', ['pt-BR'])).toBe('amo');
  });
});

describe('language rules live in src/languages', () => {
  it('loads the German IPA rules before Wiktionary without losing either', async () => {
    jest.resetModules();
    const ipa = await import('../src/languages/german/ipa');
    const wiktionary = await import('../src/utils/wiktionary');
    expect(ipa.participleIpa('gewartet', 'warten', '/ˈvaʁtn̩/')).toBe('/ɡəˈvaʁtət/');
    expect(typeof wiktionary.getWiktionaryPronunciation).toBe('function');
  });

  it('has no language check written out by hand outside src/languages', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name: string) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
      });
    const root = 'src';
    const offenders = files(root)
      .filter((path) => !path.includes(join('src', 'languages')) && !path.includes(join('src', 'data')))
      .filter((path) =>
        /\[\s*'(german|french|italian|spanish|portuguese|korean|russian|ukrainian)',\s*'[a-z]{2}'|[!=]== '(german|french|italian|spanish|portuguese|korean)'/.test(
          readFileSync(path, 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});

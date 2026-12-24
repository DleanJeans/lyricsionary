import { isNativeLanguage, isNativeLanguageList } from '../src/utils/nativeLanguages';

describe('nativeLanguages', () => {
  it('matches by name or code, ignoring case', () => {
    expect(isNativeLanguage('German', ['German'])).toBe(true);
    expect(isNativeLanguage('de', ['German'])).toBe(true);
    expect(isNativeLanguage('French', ['German'])).toBe(false);
  });
  it('is false with no language or no native languages', () => {
    expect(isNativeLanguage(undefined, ['German'])).toBe(false);
    expect(isNativeLanguage('German', [])).toBe(false);
  });
  it('validates saved lists', () => {
    expect(isNativeLanguageList(['German'])).toBe(true);
    expect(isNativeLanguageList('German')).toBe(false);
    expect(isNativeLanguageList([1])).toBe(false);
  });
});

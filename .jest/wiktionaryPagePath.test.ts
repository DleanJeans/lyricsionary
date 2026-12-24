import { wiktionaryPagePath, wiktionaryPagePaths } from '../src/utils/wiktionary';

// LYR-17: English Wiktionary splits only "a" and "i" into languages_A_to_L / languages_M_to_Z
describe('wiktionaryPagePath', () => {
  it('opens German "e" on its own page, which Wiktionary does not split', () => {
    expect(wiktionaryPagePath('e', 'German')).toBe('e');
  });

  it('opens other single letters on their own page', () => {
    expect(wiktionaryPagePath('o', 'Italian')).toBe('o');
    expect(wiktionaryPagePath('y', 'Spanish')).toBe('y');
    expect(wiktionaryPagePath('à', 'French')).toBe('%C3%A0');
  });

  it('keeps capital A and I on their own pages, which are not split', () => {
    expect(wiktionaryPagePath('I', 'English')).toBe('I');
    expect(wiktionaryPagePath('A', 'German')).toBe('A');
  });

  it('opens the A to L half of "a" and "i" for languages from A to L', () => {
    expect(wiktionaryPagePath('i', 'Italian')).toBe('i/languages_A_to_L');
    expect(wiktionaryPagePath('a', 'German')).toBe('a/languages_A_to_L');
    expect(wiktionaryPagePath('a', 'English')).toBe('a/languages_A_to_L');
  });

  it('opens the M to Z half of "a" and "i" for languages from M to Z', () => {
    expect(wiktionaryPagePath('a', 'Spanish')).toBe('a/languages_M_to_Z');
    expect(wiktionaryPagePath('i', 'Portuguese')).toBe('i/languages_M_to_Z');
  });

  it('goes by the Wiktionary section name, e.g. Serbo-Croatian for Croatian', () => {
    expect(wiktionaryPagePath('a', 'Croatian')).toBe('a/languages_M_to_Z');
  });

  it('leaves longer words alone', () => {
    expect(wiktionaryPagePath('ich', 'German')).toBe('ich');
  });
});

describe('wiktionaryPagePaths', () => {
  it('lists both halves of a split page', () => {
    expect(wiktionaryPagePaths('i')).toEqual(['i/languages_A_to_L', 'i/languages_M_to_Z']);
  });

  it('lists just the page of any other word', () => {
    expect(wiktionaryPagePaths('e')).toEqual(['e']);
  });
});

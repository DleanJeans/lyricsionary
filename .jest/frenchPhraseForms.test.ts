import { clippedFullForms } from '../src/utils/wordTransform';

describe('French phrases without a Wiktionary page', () => {
  it('tries the singular, hyphenated entry, e.g. maître-mot for maîtres mots', () => {
    expect(clippedFullForms('maîtres mots', 'French')).toEqual(['maître mot', 'maître-mot', 'maîtres-mots']);
    expect(clippedFullForms('Maître mot', 'French')).toEqual(['maître-mot']);
  });

  it('leaves short words, split phrases and other languages alone', () => {
    expect(clippedFullForms('os à moelle', 'French')).toEqual(['os-à-moelle']);
    expect(clippedFullForms('ne … pas', 'French')).toEqual([]);
    expect(clippedFullForms('maîtres mots', 'English')).toEqual([]);
  });
});

import { getShortGlosses } from '../src/utils/wiktionary';

// LYR-100: a link whose words hold a comma made the lookup throw, so the word got no suggestions
describe('getShortGlosses with separators inside a link', () => {
  it('keeps a linked phrase with a comma in it whole', () => {
    expect(
      getShortGlosses('<a href="/wiki/wow">wow</a>; <a href="/wiki/Jesus,_Mary_and_Joseph">Jesus, Mary and Joseph</a>'),
    ).toEqual([
      'wow',
      'Jesus, Mary and Joseph',
    ]);
  });

  it('keeps a linked phrase with a semicolon or a spaced slash in it whole', () => {
    expect(getShortGlosses('<a>gosh; golly</a>, <a>wow</a>')).toEqual([
      'gosh; golly',
      'wow',
    ]);
    expect(getShortGlosses('<a>gosh / golly</a>')).toEqual([
      'gosh / golly',
    ]);
  });

  it('does not throw when a link has lost its end', () => {
    // The dropped parenthetical takes the link's end with it
    expect(getShortGlosses('<a>wow (lit</a> our lady), <a>gosh</a>')).toEqual([
      'wow',
      'gosh',
    ]);
  });

  it('still splits linked words on the separators between links', () => {
    expect(getShortGlosses('<a>wow</a>, <a>gosh</a>; <a>jeez</a>')).toEqual([
      'wow',
      'gosh',
      'jeez',
    ]);
  });
});

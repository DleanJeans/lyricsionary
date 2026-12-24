import { FIND_IPA_IN_TEXT, googleIpaTabUrl, ipaFromCopiedText } from '../src/utils/scrapeGoogleIpaJS';

const findIpa = new Function('text', FIND_IPA_IN_TEXT) as (text: string) => string[];

describe('FIND_IPA_IN_TEXT', () => {
  it('finds IPA in slashes and brackets', () => {
    const text = 'AI Overview\nAmour is pronounced /a.muʁ/ in French, [aˈmuʁ] narrowly.\nMore: /a.muʁ/';
    expect(findIpa(text)).toEqual(['/a.muʁ/', '[aˈmuʁ]']);
  });

  it('skips paths, links and plain words in slashes or brackets', () => {
    expect(findIpa('https://www.google.com/search/ and/or [1] [Video] /amour/')).toEqual([]);
  });

  it('runs on a page without IPA', () => {
    expect(findIpa('')).toEqual([]);
  });
});

describe('ipaFromCopiedText', () => {

  it('reads IPA from a copied AI overview', () => {
    const copied = 'AI Overview\nThe German word "Herz" is pronounced /hɛʁt͡s/ (IPA).\nIt means heart.';
    expect(ipaFromCopiedText(copied)).toEqual(['/hɛʁt͡s/']);
  });

  it('takes a bare IPA selected on its own', () => {
    expect(ipaFromCopiedText('  ˈhɛʁt͡s ')).toEqual(['ˈhɛʁt͡s']);
  });

  it('skips a bare IPA when only slashed ones are wanted (clipboard read on focus)', () => {
    expect(ipaFromCopiedText('ˈhɛʁt͡s', false)).toEqual([]);
  });

  it('ignores ordinary copied text', () => {
    expect(ipaFromCopiedText('Herz')).toEqual([]);
    expect(ipaFromCopiedText('https://www.google.com/search?q=Herz')).toEqual([]);
    expect(ipaFromCopiedText('')).toEqual([]);
  });

  it('opens Google without igu=1 so the AI overview shows', () => {
    expect(googleIpaTabUrl('Deutsch IPA: Herz')).toBe('https://www.google.com/search?q=Deutsch%20IPA%3A%20Herz');
  });
});

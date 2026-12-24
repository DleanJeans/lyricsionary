import { getCompoundParts, getSplitPositions, joinCompoundIpa, parseManualSplit, splitAtPositions, splitCompound } from '../src/languages/german/compounds';
import { isGermanLanguage } from '../src/languages/german';

const known = new Set(['liebe', 'brief', 'hand', 'schuh', 'haus', 'tür', 'arbeit', 'zimmer', 'kinder', 'garten']);

describe('splitCompound', () => {
  it('splits a two-part compound', () => {
    expect(splitCompound('Handschuh', known)).toEqual([
      { text: 'Hand', lemma: 'hand', lookup: 'Hand' },
      { text: 'schuh', lemma: 'schuh', lookup: 'Schuh' },
    ]);
  });

  it('handles a linking element', () => {
    expect(splitCompound('Liebesbrief', known)).toEqual([
      { text: 'Liebes', lemma: 'liebe', lookup: 'Liebe' },
      { text: 'brief', lemma: 'brief', lookup: 'Brief' },
    ]);
  });

  it('splits three parts', () => {
    expect(splitCompound('Arbeitszimmertür', known)?.map((p) => p.text)).toEqual(['Arbeits', 'zimmer', 'tür']);
  });

  it('prefers the fewest parts', () => {
    expect(splitCompound('Kindergarten', new Set([...known, 'kind', 'ergarten']))?.map((p) => p.text)).toEqual([
      'Kinder',
      'garten',
    ]);
  });

  it('returns null for known words', () => {
    expect(splitCompound('Liebe', known)).toBeNull();
  });

  it('returns null when parts are unknown', () => {
    expect(splitCompound('Fernseher', known)).toBeNull();
  });
});

describe('splitCompound with a prefix', () => {
  it('does not split Einfluss into ein + fluss, but still splits longer compounds', () => {
    const words = new Set(['ein', 'fluss', 'kauf', 'liste']);
    expect(splitCompound('Einfluss', words)).toBeNull();
    expect(splitCompound('Einkaufsliste', words)?.map((p) => p.text)).toEqual(['Ein', 'kaufs', 'liste']);
  });
});

describe('parseManualSplit', () => {
  it('parses hyphens and spaces', () => {
    expect(parseManualSplit('Fernseher', 'Fern-seher')).toEqual(['Fern', 'seher']);
    expect(parseManualSplit('Fernseher', 'fern seher')).toEqual(['fern', 'seher']);
  });

  it('rejects splits that do not spell the word', () => {
    expect(parseManualSplit('Fernseher', 'Fern-sehen')).toBeNull();
    expect(parseManualSplit('Fernseher', 'Fernseher')).toBeNull();
  });
});

describe('getCompoundParts', () => {
  it('prefers manual splits', () => {
    expect(getCompoundParts('Fernseher', { fernseher: ['fern', 'seher'] }, known)?.map((p) => p.text)).toEqual([
      'Fern',
      'seher',
    ]);
  });

  it('falls back to automatic split', () => {
    expect(getCompoundParts('Haustür', {}, known)?.map((p) => p.text)).toEqual(['Haus', 'tür']);
  });
});

describe('lookup spelling', () => {
  it('uses the saved spelling when known', () => {
    const saved = new Map([['liebe', 'Liebe'], ['brief', 'Brief']]);
    expect(splitCompound('Liebesbrief', saved)?.map((p) => p.lookup)).toEqual(['Liebe', 'Brief']);
  });

  it('capitalizes saved lowercase parts of a capitalized word', () => {
    const saved = new Map([['liebe', 'liebe'], ['brief', 'Brief']]);
    expect(splitCompound('Liebesbrief', saved)?.map((p) => p.lookup)).toEqual(['Liebe', 'Brief']);
  });

  it('capitalizes parts of a capitalized word', () => {
    expect(getCompoundParts('Fernseher', { fernseher: ['fern', 'seher'] }, known)?.map((p) => p.lookup)).toEqual([
      'Fern',
      'Seher',
    ]);
  });

  it('keeps parts of a lowercase word lowercase', () => {
    expect(getCompoundParts('wunderschön', { wunderschön: ['wunder', 'schön'] }, known)?.map((p) => p.lookup)).toEqual([
      'wunder',
      'schön',
    ]);
  });
});

describe('isGermanLanguage', () => {
  it('detects German', () => {
    expect(isGermanLanguage(['German'])).toBe(true);
    expect(isGermanLanguage(['de'])).toBe(true);
    expect(isGermanLanguage(['French'])).toBe(false);
    expect(isGermanLanguage(undefined)).toBe(false);
  });
});

describe('split positions', () => {
  it('finds where segments meet', () => {
    expect(getSplitPositions(['Liebes', 'brief'])).toEqual([6]);
    expect(getSplitPositions(['Haus', 'tür', 'schlüssel'])).toEqual([4, 7]);
    expect(getSplitPositions(['Wort'])).toEqual([]);
  });

  it('cuts a word at positions in any order', () => {
    expect(splitAtPositions('Liebesbrief', [6])).toEqual(['Liebes', 'brief']);
    expect(splitAtPositions('Haustürschlüssel', [7, 4])).toEqual(['Haus', 'tür', 'schlüssel']);
  });

  it('ignores positions at the edges and duplicates', () => {
    expect(splitAtPositions('Wort', [0, 4])).toEqual(['Wort']);
    expect(splitAtPositions('Liebesbrief', [6, 6])).toEqual(['Liebes', 'brief']);
  });
});

describe('joinCompoundIpa', () => {
  it('joins the parts and makes later stresses secondary', () => {
    const parts = splitCompound('Handschuh', known)!;
    expect(joinCompoundIpa(parts, ['/ˈhant/', 'ˈʃuː'])).toBe('ˈhantˌʃuː');
  });

  it('keeps the linking element', () => {
    const parts = splitCompound('Liebesbrief', known)!;
    expect(joinCompoundIpa(parts, ['/ˈliːbə/', '[bʁiːf]'])).toBe('ˈliːbəsbʁiːf');
  });

  it('takes the first of several transcriptions', () => {
    const parts = splitCompound('Handschuh', known)!;
    expect(joinCompoundIpa(parts, ['/ˈhant/, /hant/', '/ˈʃuː/'])).toBe('ˈhantˌʃuː');
  });

  it('needs IPA for every part', () => {
    const parts = splitCompound('Handschuh', known)!;
    expect(joinCompoundIpa(parts, ['/ˈhant/', undefined])).toBeNull();
    expect(joinCompoundIpa(parts, ['/ˈhant/', ' '])).toBeNull();
  });
});

describe('hyphenated words', () => {
  it('splits at the hyphen by itself', () => {
    expect(getCompoundParts('Nebelaktions-Enthusiast', {}, known)?.map((p) => p.text)).toEqual(['Nebelaktions', 'Enthusiast']);
  });

  it('keeps the hyphen to show it in lyrics', () => {
    expect(getCompoundParts('Nebelaktions-Enthusiast', {}, known)?.[0].after).toBe('-');
  });

  it('lets a manual split cut a part further', () => {
    const word = 'Nebelaktions-Enthusiast';
    const parts = splitAtPositions(word, [5]);
    expect(parts).toEqual(['Nebel', 'aktions', 'Enthusiast']);
    expect(getCompoundParts(word, { [word.toLowerCase()]: parts }, known)?.map((p) => p.text)).toEqual(parts);
  });

  it('starts the editor with the parts', () => {
    const word = 'Nebelaktions-Enthusiast';
    const parts = getCompoundParts(word, {}, known)!;
    expect(splitAtPositions(word, getSplitPositions(parts.map((p) => p.text + (p.after ?? ''))))).toEqual(['Nebelaktions', 'Enthusiast']);
  });

  it('leaves a lone dash alone', () => {
    expect(getCompoundParts('-', {}, known)).toBeNull();
    expect(getCompoundParts('E-', {}, known)).toBeNull();
  });
});

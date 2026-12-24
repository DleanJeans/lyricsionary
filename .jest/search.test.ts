import { exactQuery, findSearchMatches, matchesSearch, plainQuery, searchRank, sortBySearch } from '../src/utils/search';

const matched = (text: string, query: string) => findSearchMatches(text, query).map(([s, e]) => text.slice(s, e));

describe('search', () => {
  it('ignores case and accents', () => {
    expect(matchesSearch('Mi Corazón', 'corazon')).toBe(true);
    expect(matchesSearch('Mi corazon', 'CORAZÓN')).toBe(true);
    expect(matchesSearch('Mi corazón', 'amor')).toBe(false);
    expect(matchesSearch(undefined, 'amor')).toBe(false);
  });

  it('folds ligatures', () => {
    expect(matchesSearch('Mon cœur', 'coeur')).toBe(true);
    expect(matchesSearch('Straße', 'strasse')).toBe(true);
  });

  it('maps matches back to the original text', () => {
    expect(matched('Mi Corazón, corazón', 'corazon')).toEqual(['Corazón', 'corazón']);
    expect(matched('Mon cœur', 'coe')).toEqual(['cœ']);
    expect(matched('Mon cœur', 'oeur')).toEqual(['œur']);
    expect(matched('abc', '')).toEqual([]);
  });
});

import { findLyricMatch } from '../src/utils/search';

describe('findLyricMatch', () => {
  const song = {
    originalLyrics: 'Mi corazón\nTe quiero',
    translations: [{ lyrics: 'My heart\nI love you' }],
  };
  it('finds a line of the lyrics ignoring accents', () => {
    expect(findLyricMatch(song, 'CORAZON')).toEqual({ line: 'Mi corazón', original: 'Mi corazón' });
  });
  it('finds a translation line and gives the song line at the same place', () => {
    expect(findLyricMatch(song, 'love you')).toEqual({ line: 'I love you', original: 'Te quiero' });
  });
  it('finds nothing for no match or an empty query', () => {
    expect(findLyricMatch(song, 'xyz')).toBeNull();
    expect(findLyricMatch(song, '  ')).toBeNull();
  });
});

describe('exact search in quotes', () => {
  it('only matches the whole word', () => {
    expect(matchesSearch('geht', '"e"')).toBe(false);
    expect(matchesSearch('e', '"e"')).toBe(true);
    expect(matchesSearch('Ich sage: E', '"e"')).toBe(true);
    expect(matchesSearch('l\'été', '"ete"')).toBe(true);
    expect(matchesSearch('étés', '"ete"')).toBe(false);
    expect(matchesSearch('bei', 'e')).toBe(true);
  });
  it('accepts curly quotes and ignores accents and case', () => {
    expect(matchesSearch('Le Cœur', '\u201ccoeur\u201d')).toBe(true);
    expect(matchesSearch('der Mann', '"Mann"')).toBe(true);
  });
  it('highlights only whole words', () => {
    expect(matched('e bei e', '"e"')).toEqual(['e', 'e']);
  });
  it('plainQuery strips the quotes', () => {
    expect(exactQuery('"e"')).toBe('e');
    expect(exactQuery('e')).toBeNull();
    expect(exactQuery('""')).toBeNull();
    expect(plainQuery(' "e" ')).toBe('e');
    expect(plainQuery(' e ')).toBe('e');
  });
});

describe('sortBySearch', () => {
  const words = ['geht', 'ne', 'es', 'e', 'er', 'nach', 'É'];
  const sorted = (q: string) => sortBySearch(words, q, (w) => [w]);
  it('puts the exact word first, then words starting with it, then the rest', () => {
    expect(sorted('e')).toEqual(['e', 'É', 'es', 'er', 'geht', 'ne', 'nach']);
  });
  it('keeps the order of ties and of no search', () => {
    expect(sorted('')).toBe(words);
    expect(sorted('e').slice(2, 4)).toEqual(['es', 'er']);
  });
  it('ranks quoted queries as exact first', () => {
    expect(searchRank('e', '"e"')).toBe(0);
    expect(searchRank('geht', 'e')).toBe(2);
    expect(searchRank('er', 'e')).toBe(1);
    expect(searchRank('nach', 'e')).toBe(3);
  });
});

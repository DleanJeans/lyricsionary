import { orderElisionMeanings } from '../src/languages/french';

describe('orderElisionMeanings', () => {
  it("puts the verb meaning before reflexive s'", () => {
    expect(orderElisionMeanings(["s'", 'oublier'], ['yourself', 'lose'])).toEqual(['lose', 'yourself']);
    expect(orderElisionMeanings(['s’', 'oublier'], ['yourself', ''])).toEqual(['', 'yourself']);
  });
  it("swaps l' only when it means an object pronoun", () => {
    expect(orderElisionMeanings(["l'", 'émeut'], ['her', 'moves'])).toEqual(['moves', 'her']);
    expect(orderElisionMeanings(["l'", 'amour'], ['the', 'love'])).toEqual(['the', 'love']);
  });
  it('keeps other elisions in order', () => {
    expect(orderElisionMeanings(["j'", 'ai'], ['I', 'have'])).toEqual(['I', 'have']);
  });
});

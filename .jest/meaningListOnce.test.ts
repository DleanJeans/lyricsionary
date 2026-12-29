import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { pickedSuggestion, suggestionList } from '../src/utils/wordMeanings';

const read = (file: string) => readFileSync(file, 'utf8');
const meaning = (text: string, partOfSpeech = 'Verb', description?: string) => ({ text, partOfSpeech, ...(description ? { description } : {}) });

// LYR-629: Word Editor's Meanings tab shows Wiktionary's suggestions once
describe('where the Wiktionary suggestions show', () => {
  it('leaves them to the open context card', () => {
    expect(suggestionList(true, true)).toBe('hidden');
  });

  it('is one line above the cards while all are folded, and the whole list for a word with none', () => {
    expect(suggestionList(false, true)).toBe('line');
    expect(suggestionList(false, false)).toBe('full');
  });

  it('is wired to the card that is open', () => {
    const screen = read('src/screens/WordLookupScreen.tsx');
    expect(screen).toContain('suggestionList(openContext.uid !== undefined, openContext.hasCards)');
    expect(screen).toContain('list={meaningList}');
    expect(screen).toContain('openUid={openContext.uid}');
  });
});

describe('the picked suggestion', () => {
  const all = [meaning('notice'), meaning('point out'), meaning('notice', 'Noun'), meaning('Mary', 'Proper noun', 'a female given name')];

  it('is the one in the meaning box', () => {
    expect(pickedSuggestion(all, 'point out')).toBe(all[1]);
    expect(pickedSuggestion(all, 'Mary')).toBe(all[3]);
  });

  it('is only one of two that read the same, by word type', () => {
    expect(pickedSuggestion(all, 'notice', 'noun')).toBe(all[2]);
    expect(pickedSuggestion(all, 'notice', 'verb')).toBe(all[0]);
    expect(pickedSuggestion(all, 'notice')).toBe(all[0]);
  });

  it('goes by the meaning, not its case or a verb\'s "to"', () => {
    expect(pickedSuggestion(all, 'to point out')).toBe(all[1]);
    expect(pickedSuggestion(all, 'Point out')).toBe(all[1]);
  });

  it('is none for a meaning typed by hand or left empty', () => {
    expect(pickedSuggestion(all, 'spot')).toBeUndefined();
    expect(pickedSuggestion(all, '')).toBeUndefined();
  });

  it('stays in the list, outlined, and its text flies up to the box (LYR-563)', () => {
    const card = read('src/components/WordSenseCard.tsx');
    expect(card).toContain('<WordTypeGroups items={suggestions}');
    expect(card).toContain('picked && styles.suggestionPicked');
    expect(card).toContain('onPress={() => pickSuggestion(suggestion)}');
    expect(card).toContain('<PickGhosts flight={flight} />');
  });
});

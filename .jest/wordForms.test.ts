import type { WordEntry } from '../src/types';
import { findSavedWord, linkedForms, similarWords, linkForms, formIpa, hasSpelling, mergeWordEntries, splitForm } from '../src/utils/wordForms';
import { songWordIndex, gapWord } from '../src/utils/lyricGaps';

const entry = (over: Partial<WordEntry>): WordEntry => ({
  id: over.word ?? 'x',
  word: 'x',
  language: 'French',
  pronunciation: '',
  contexts: [],
  lastLookedUp: 0,
  ...over,
});

describe('mergeWordEntries', () => {
  const veux = entry({
    word: 'veux',
    contexts: [{ context: 'Je veux', songId: 's1' }],
    masteryLevel: 'Seen',
    quiz: { streak: 1, correct: 1, wrong: 2, lastWrongAt: 50 },
    savedAt: 100,
    lastLookedUp: 300,
  });
  const voulez = entry({
    word: 'voulez',
    contexts: [{ context: 'Vous voulez', songId: 's2' }, { context: 'Je veux', songId: 's1' }],
    masteryLevel: 'Recognized',
    quiz: { streak: 2, correct: 5, wrong: 0, lastCountedDay: '2026-10-30', lastCorrectAt: 90 },
    savedAt: 50,
    lastLookedUp: 200,
    note: 'vous form',
  });
  const merged = mergeWordEntries(veux, voulez);

  it('keeps every context once, and the form', () => {
    expect(merged.word).toBe('veux');
    expect(merged.contexts.map((c) => c.context)).toEqual(['Je veux', 'Vous voulez']);
    expect(merged.forms).toEqual(['voulez']);
    expect(merged.note).toBe('vous form');
  });

  it('keeps the higher level with its streak, and adds up the answers', () => {
    expect(merged.masteryLevel).toBe('Recognized');
    expect(merged.quiz).toMatchObject({ streak: 2, lastCountedDay: '2026-10-30', correct: 6, wrong: 2, lastWrongAt: 50, lastCorrectAt: 90 });
    expect(merged.savedAt).toBe(50);
    expect(merged.lastLookedUp).toBe(300);
  });

  it("carries the merged word's own forms", () => {
    const again = mergeWordEntries(entry({ word: 'vouloir' }), merged);
    expect(again.forms).toEqual(['veux', 'voulez']);
  });
});

describe('finding a merged form', () => {
  const vouloir = entry({ word: 'vouloir', forms: ['veux'] });
  const words = [vouloir, entry({ word: 'Veux', language: 'English' })];

  it('finds the word by a form, in its language', () => {
    expect(hasSpelling(vouloir, 'VEUX')).toBe(true);
    expect(findSavedWord(words, 'veux', 'French')).toBe(vouloir);
    expect(findSavedWord(words, 'veux', 'English')?.language).toBe('English');
  });

  it('prefers a word saved with that spelling over a form', () => {
    const veux = entry({ word: 'veux' });
    expect(findSavedWord([vouloir, veux], 'veux', 'French')).toBe(veux);
    expect(songWordIndex([vouloir, veux], ['French']).get('veux')).toBe(veux);
  });

  it("indexes forms for the lyrics, but doesn't make them gaps", () => {
    const known = entry({ word: 'vouloir', forms: ['veux'], masteryLevel: 'Recalled' });
    const index = songWordIndex([known], ['French']);
    expect(index.get('veux')).toBe(known);
    expect(gapWord(index, 'veux', Date.now())).toBeUndefined();
    expect(gapWord(index, 'vouloir', Date.now())).toBe(known);
  });
});

describe('splitForm', () => {
  it('gives the form back its contexts', () => {
    const merged = entry({
      word: 'veux',
      forms: ['voulez'],
      contexts: [{ context: 'Je veux' }, { context: 'Vous voulez, hein' }],
      masteryLevel: 'Recalled',
    });
    const [kept, split] = splitForm(merged, 'voulez', 'new', 5);
    expect(kept.forms).toBeUndefined();
    expect(kept.contexts.map((c) => c.context)).toEqual(['Je veux']);
    expect(kept.masteryLevel).toBe('Recalled');
    expect(split).toMatchObject({ id: 'new', word: 'voulez', language: 'French', masteryLevel: 'Seen', savedAt: 5 });
    expect(split.contexts.map((c) => c.context)).toEqual(['Vous voulez, hein']);
  });
});

describe('form IPA', () => {
  const veux = entry({ word: 'veux', pronunciation: '/vø/', contexts: [{ context: 'Je veux' }] });
  const voulez = entry({ word: 'voulez', pronunciation: '/vule/', contexts: [{ context: 'Vous voulez' }] });
  const merged = mergeWordEntries(veux, voulez);

  it('keeps the merged form its own IPA and the saved word its own', () => {
    expect(merged.pronunciation).toBe('/vø/');
    expect(formIpa(merged, 'Voulez')).toBe('/vule/');
    expect(formIpa(merged, 'veux')).toBeUndefined();
  });

  it('gives it back when the form is split out', () => {
    const [kept, split] = splitForm(merged, 'voulez', 'new', 5);
    expect(split.pronunciation).toBe('/vule/');
    expect(kept.formIpas).toBeUndefined();
  });

  it('keeps nothing extra when the IPAs match', () => {
    expect(mergeWordEntries(veux, entry({ word: 'vœux', pronunciation: '/vø/' })).formIpas).toBeUndefined();
  });
});

describe('linkForms', () => {
  const a = entry({ id: 'a', word: 'vouloir' });
  const b = entry({ id: 'b', word: 'veux' });
  const c = entry({ id: 'c', word: 'voulez' });
  it('links forms to a base and unlinks them', () => {
    const linked = linkForms([a, b, c], ['b', 'c'], 'a');
    expect(linkedForms(linked, a).map((w) => w.word)).toEqual(['veux', 'voulez']);
    expect(linkForms(linked, ['b'], undefined).find((w) => w.id === 'b')?.baseId).toBeUndefined();
  });
  it('keeps bases one level deep', () => {
    const linked = linkForms([a, b, c], ['b'], 'a');
    expect(linkForms(linked, ['c'], 'b').find((w) => w.id === 'c')?.baseId).toBe('a');
    expect(linkForms(linked, ['a'], 'c').find((w) => w.id === 'b')?.baseId).toBe('c');
  });
});

describe('similarWords', () => {
  it('puts words that look alike first and drops the rest', () => {
    const words = ['1', '100', 'ganze', 'ganzen', 'gern', 'haus'].map((word) => entry({ id: word, word }));
    const found = similarWords(words, 'ganz').map((w) => w.word);
    expect(found.slice(0, 2)).toEqual(['ganze', 'ganzen']);
    expect(found).not.toContain('1');
    expect(found).not.toContain('haus');
  });
});

describe('German nouns apart from verbs', () => {
  it('does not match a lowercase word to a saved capitalized noun', () => {
    const muss = entry({ word: 'Muss', language: 'German', id: 'm' });
    expect(findSavedWord([muss], 'muss', 'German')).toBeUndefined();
    expect(findSavedWord([muss], 'Muss', 'German')).toBe(muss);
  });
  const leben = entry({ word: 'leben', language: 'German' });
  const noun = entry({ word: 'Leben', language: 'German', id: 'noun' });
  it('does not match a capitalized word to a saved lowercase one', () => {
    expect(findSavedWord([leben], 'Leben', 'German')).toBeUndefined();
    expect(findSavedWord([leben], 'leben', 'German')).toBe(leben);
  });
  it('keeps both entries apart once both are saved', () => {
    expect(findSavedWord([noun, leben], 'leben', 'German')).toBe(leben);
    expect(findSavedWord([leben, noun], 'Leben', 'German')).toBe(noun);
  });
  it('still matches case-insensitively in other languages', () => {
    expect(findSavedWord([entry({ word: 'amour' })], 'Amour', 'French')?.word).toBe('amour');
  });
});

import type { WordEntry } from '../src/types';
import { languagesBelowA1, cefrProgress } from '../src/utils/cefr';
import { quickReadItem } from '../src/utils/quickQuiz';
import { buildReviewItems, pickVersionOf, quizTypeId, buildPreviewItem } from '../src/utils/reviewQuiz';
import { afterTypeAnswer, askableTypes, availableTypes, easyChanges, isBelowA1, setBelowA1, skillPoints, skillsForSetting, wordScore } from '../src/utils/skills';
import { buildLyricQuiz } from '../src/utils/wordQuiz';

// LYR-592: below A1 a word is asked Pick the meaning and Pick the word before anything that leans on its line
const word = (text: string, definition: string, more: Partial<WordEntry> = {}): WordEntry => ({
  id: text,
  word: text,
  language: 'fr',
  pronunciation: '/x/',
  contexts: [{ context: `Je vois ${text}`, definition, translation: `I see ${definition}`, songId: 's1' }],
  lastLookedUp: 0,
  savedAt: 0,
  audio: [],
  ...more,
});
const words = [word('porte', 'door'), word('chat', 'cat'), word('chien', 'dog'), word('pomme', 'apple'), word('lune', 'moon')];
const tick = { correct: true, at: 1 };
const DAY = 24 * 60 * 60 * 1000;
const now = 100 * DAY;
const first = (w: WordEntry, all = words) => buildReviewItems([w], all.map((x) => (x.id === w.id ? w : x)))[0];

beforeEach(() => setBelowA1(new Set(['french'])));
afterEach(() => setBelowA1(new Set()));

describe('Review below A1', () => {
  it("asks Pick the meaning first, with the word's line (LYR-625)", () => {
    const item = first(words[0]);
    expect(item).toMatchObject({ typeId: 'meaning', way: 'meaning', line: 'Je vois porte' });
    expect(item.lineAfter).toBeFalsy();
  });

  it('then asks Pick the word from the meaning alone', () => {
    const item = first(word('porte', 'door', { quizTypes: { meaning: tick } }));
    expect(item).toMatchObject({ typeId: 'word-pick', way: 'word', kind: 'lyric', lineAfter: true, hint: 'door', line: 'Je vois porte' });
    expect(item.typed).toBeFalsy();
    expect(item.quiz.options).toHaveLength(4);
    expect(item.quiz.options[item.quiz.answerIndex]).toBe('porte');
    expect(item.target?.answer).toBe('door');
    expect(pickVersionOf(item)).toBeNull();
  });

  it('asks both before any Fill in the blank, also one missed before or after a quick answer', () => {
    const order = (w: WordEntry) => askableTypes(w, now).map((t) => t.id);
    expect(order(words[0]).slice(0, 2)).toEqual(['meaning', 'word-pick']);
    expect(order(word('porte', 'door', { quizTypes: { lyric: { correct: false, at: 1 } } })).slice(0, 2)).toEqual(['meaning', 'word-pick']);
    // A quick right answer takes Meaning to 50
    const answered = { ...words[0], ...afterTypeAnswer(words[0], 'meaning', true, false, 1) };
    const quick = { ...words[0], ...easyChanges(words[0], answered, 'meaning', 1).changes };
    expect(skillPoints(quick, 'meaning')).toBe(50);
    expect(order(quick)[0]).toBe('word-pick');
    expect(skillPoints({ ...quick, ...afterTypeAnswer(quick, 'word-pick', true, false, 2) }, 'meaning')).toBe(75);
  });

  it('leaves the quizzes that need the line for last', () => {
    const w = word('porte', 'door', { quizTypes: { meaning: tick, 'word-pick': tick }, audio: [{ url: 'a' }] as WordEntry['audio'] });
    const needsLine = askableTypes(w, now).map((t) => t.needs.includes('line'));
    expect(needsLine).toContain(true);
    expect(needsLine).toEqual([...needsLine].sort());
  });

  it('still asks something when there are too few words to pick from', () => {
    const two = words.slice(0, 2);
    expect(buildReviewItems(two, two).map((i) => i.typeId)).toEqual(['meaning-typed', 'meaning-typed']);
  });

  it("is asked in the Quick quiz too, which looks for no Fill in the blank first", () => {
    const list = [word('porte', 'door', { quizTypes: { meaning: tick } })];
    expect(quickReadItem(list, words, [], Date.now(), () => 0)).toMatchObject({ typeId: 'word-pick', lineAfter: true });
    setBelowA1(new Set());
    expect(quickReadItem(list, words, [], Date.now(), () => 0)?.typeId).toBe('lyric');
  });
});

describe('from A1 up', () => {
  beforeEach(() => setBelowA1(new Set()));

  it('asks as before: the line shown, then Fill in the blank', () => {
    expect(first(words[0]).lineAfter).toBeUndefined();
    expect(first(word('porte', 'door', { quizTypes: { meaning: tick } })).typeId).toBe('lyric');
    expect(availableTypes(words[0]).map((t) => t.id)).not.toContain('word-pick');
  });

  it('keeps the points Pick the word gave below it', () => {
    const w = word('porte', 'door', { quizTypes: { meaning: tick, 'word-pick': tick } });
    expect(skillPoints(w, 'meaning')).toBe(50);
    setBelowA1(new Set(['french']));
    expect(skillPoints(w, 'meaning')).toBe(50);
  });
});

describe('Pick the word and the score', () => {
  it("takes nothing off any word's skills or score", () => {
    const types = ['meaning', 'lyric', 'lyric-blind', 'meaning-ipa', 'meaning-typed', 'lyric-typed', 'say-word', 'lyric-listen'];
    for (let mask = 0; mask < 1 << types.length; mask++) {
      const quizTypes = Object.fromEntries(types.filter((_, i) => mask & (1 << i)).map((id) => [id, tick]));
      for (const w of [word('porte', 'door', { quizTypes }), word('porte', 'door', { quizTypes, pronunciation: '', contexts: [{ context: '', definition: 'door' }] })]) {
        setBelowA1(new Set());
        const before = [wordScore({ ...w }), skillPoints({ ...w }, 'meaning')];
        setBelowA1(new Set(['french']));
        expect([wordScore({ ...w }), skillPoints({ ...w }, 'meaning')]).toEqual(before);
      }
    }
  });

  it('goes with a Meaning set back to half by hand', () => {
    const w = word('porte', 'door', { quizTypes: { meaning: tick, lyric: tick, 'word-pick': tick } });
    expect(skillPoints(w, 'meaning')).toBe(75);
    expect(skillPoints({ ...w, ...skillsForSetting(w, 'meaning', 50, now) }, 'meaning')).toBe(50);
  });
});

describe('Pick the word', () => {
  it("never offers a word that means the same", () => {
    const same = [...words, word('portail', 'the door'), word('entrée', 'door, entrance')];
    for (let i = 0; i < 20; i++) {
      const { options } = buildLyricQuiz({ entry: words[0], answer: 'door', byMeaning: true }, same)!;
      expect(options).not.toContain('portail');
      expect(options).not.toContain('entrée');
    }
  });

  it("can be tried on any word, and is told from Type the word's Pick from 4", () => {
    setBelowA1(new Set());
    expect(buildPreviewItem('word-pick', words[0], words, [])).toMatchObject({ typeId: 'word-pick', lineAfter: true });
    expect(quizTypeId({ kind: 'lyric', wordOnly: true })).toBe('word-pick');
    expect(quizTypeId({ kind: 'lyric', wordOnly: true, typed: true })).toBe('meaning-typed');
    expect(quizTypeId({ kind: 'lyric', wordOnly: true, switched: true })).toBe('meaning-typed');
  });
});

describe('which languages are below A1', () => {
  const known = (n: number, language: string) =>
    Array.from({ length: n }, (_, i) => word(`${language}${i}`, `m${i}`, { language, skillCarry: { meaning: { easy: 2, hard: 2 } } }));

  it('goes by Meaning, as the level card counts it', () => {
    // French is A1 at 500 words
    const all = [...known(499, 'French'), ...known(3, 'de')];
    expect(languagesBelowA1(all)).toEqual(new Set(['french', 'german']));
    expect(cefrProgress(all, 'French').level).toBe('A0');
    const more = [...all, ...known(1, 'fr').map((w) => ({ ...w, id: 'one more' }))];
    expect(languagesBelowA1(more)).toEqual(new Set(['german']));
    expect(cefrProgress(more, 'French').level).toBe('A1');
  });

  it('counts the known list, and a word with its forms once', () => {
    const list = { french: Array.from({ length: 499 }, (_, i) => `k${i}`) };
    const [base] = known(1, 'fr');
    const form = { ...base, id: 'form', baseId: base.id };
    expect(languagesBelowA1([form], list)).toEqual(new Set());
    expect(languagesBelowA1([base, form], { french: list.french.slice(1) })).toEqual(new Set(['french']));
  });

  it('is kept up by the store', async () => {
    const { useStore } = await import('../src/store/useStore');
    useStore.setState({ words: known(2, 'de') });
    expect(isBelowA1('German')).toBe(true);
    useStore.setState({ words: [] });
    expect(isBelowA1('German')).toBe(false);
  });
});

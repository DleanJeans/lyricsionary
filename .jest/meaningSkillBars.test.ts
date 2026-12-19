import type { WordEntry } from '../src/types';
import { buildReviewItems } from '../src/utils/reviewQuiz';
import {
  afterLineBoost,
  afterTypeAnswer,
  askableTypes,
  definitionInLine,
  hasSenses,
  isUnlocked,
  meaningScores,
  rekeySenses,
  sensePoints,
  setSpeakingOff,
  skillPoints,
  skillsForSetting,
  splitSenses,
  targetMeaning,
  wordScore,
  type SkillWord,
} from '../src/utils/skills';

// LYR-80: Schloss means "castle" and "lock", so each meaning gets its own Meaning bar
const start = new Date(2026, 11, 20, 10).getTime();
const CASTLE_LINE = 'Das Schloss am See';
const LOCK_LINE = 'Der Schlüssel passt nicht ins Schloss';
const schloss = (extra: Partial<SkillWord> = {}): SkillWord => ({
  language: 'German',
  pronunciation: 'ʃlɔs',
  audio: [{}],
  contexts: [
    { context: CASTLE_LINE, definition: 'castle' },
    { context: 'Ein Schloss aus Glas', definition: 'castle' },
    { context: LOCK_LINE, definition: 'lock' },
  ],
  ...extra,
});
const answer = (w: SkillWord, id: string, definition?: string, correct = true, at = start) => ({ ...w, ...afterTypeAnswer(w, id, correct, false, at, definition) });
const full = { easy: 2, hard: 2 };

beforeEach(() => setSpeakingOff([]));

describe('a Meaning bar for each meaning (LYR-80)', () => {
  it('leaves a word with one meaning as it was', () => {
    const herz: SkillWord = { language: 'German', pronunciation: 'hɛʁts', contexts: [{ context: 'Mein Herz', definition: 'heart' }] };
    expect(hasSenses(herz)).toBe(false);
    expect(meaningScores(herz)).toEqual([]);
    const after = answer(herz, 'meaning', 'heart');
    expect(after.senses).toBeUndefined();
    expect(skillPoints(after, 'meaning')).toBe(skillPoints({ ...herz, quizTypes: after.quizTypes }, 'meaning'));
  });

  it("averages the meanings' bars, the first one keeping the Meaning it had before its second meaning came", () => {
    const w = schloss({ skillCarry: { meaning: full } });
    expect(hasSenses(w)).toBe(true);
    expect(meaningScores(w)).toEqual([
      { key: 'castle', points: 100 },
      { key: 'lock', points: 0 },
    ]);
    expect(skillPoints(w, 'meaning')).toBe(50);
    expect(targetMeaning(w)).toBe('lock');
  });

  it('counts an answer only for the meaning asked', () => {
    let w = schloss();
    w = answer(w, 'meaning', 'lock');
    expect(sensePoints(w, 'lock')).toBeGreaterThan(0);
    expect(sensePoints(w, 'castle')).toBe(0);
    // Type in the blank counts toward Writing for the word and toward Meaning for "castle" only
    const before = sensePoints(w, 'lock');
    w = answer(w, 'lyric-typed', 'castle');
    expect(sensePoints(w, 'lock')).toBe(before);
    expect(sensePoints(w, 'castle')).toBeGreaterThan(0);
    expect(skillPoints(w, 'writing')).toBeGreaterThan(0);
  });

  it('asks a Meaning quiz again for a meaning that has not had it', () => {
    let w = schloss();
    w = answer(w, 'meaning', 'castle');
    w = answer(w, 'lyric', 'castle');
    expect(targetMeaning(w)).toBe('lock');
    const asked = askableTypes(w, start).map((t) => t.id);
    expect(asked).toContain('meaning');
    expect(asked).toContain('lyric');
  });

  it("unlocks Listening, Writing and Speaking by the meaning known best, so a new meaning doesn't lock them again", () => {
    const w = schloss({ senses: { castle: { carry: { easy: 2, hard: 0 } } } });
    expect(skillPoints(w, 'meaning')).toBe(25);
    expect(isUnlocked(w, 'writing')).toBe(true);
  });

  it('gives every meaning the word had at the update its Meaning so far, and a meaning saved later none', () => {
    const w = splitSenses(schloss({ skillCarry: { meaning: full } }));
    expect(meaningScores(w).map((s) => s.points)).toEqual([100, 100]);
    // Meaning stays 100 as before, with Listening, Writing and Speaking still at 0
    expect(wordScore(w)).toBe(25);
    const added = { ...w, contexts: [...w.contexts!, { context: 'Ein Schloss im Ohr', definition: 'palace' }] };
    expect(sensePoints(added, 'palace')).toBe(0);
    expect(skillPoints(added, 'meaning')).toBe(67);
  });

  it('keeps a meaning\u2019s progress when its definition is edited', () => {
    const before = splitSenses(schloss({ skillCarry: { meaning: full } }));
    const edited = { ...before, contexts: before.contexts!.map((c) => (c.definition === 'lock' ? { ...c, definition: 'padlock' } : c)) };
    const senses = rekeySenses(before, edited);
    expect(Object.keys(senses ?? {}).sort()).toEqual(['castle', 'padlock']);
    expect(sensePoints({ ...edited, senses }, 'padlock')).toBe(100);
  });

  it('sets one meaning by hand, or all of them', () => {
    const w = splitSenses(schloss({ skillCarry: { meaning: full } }));
    const one = { ...w, ...skillsForSetting(w, 'meaning', 0, start, 'lock') };
    expect(meaningScores(one).map((s) => s.points)).toEqual([100, 0]);
    const all = { ...w, ...skillsForSetting(w, 'meaning', 50, start) };
    expect(meaningScores(all).map((s) => s.points)).toEqual([50, 50]);
  });

  it("gives a line's Meaning boost to the meaning that line uses", () => {
    const w = splitSenses(schloss());
    const boosted = { ...w, ...afterLineBoost(w, start, definitionInLine(w.contexts, LOCK_LINE)) };
    expect(sensePoints(boosted, 'lock')).toBe(10);
    expect(sensePoints(boosted, 'castle')).toBe(0);
  });

  it('asks Review about the weakest meaning, from a line saved with it', () => {
    const entry = {
      ...(schloss({ senses: { castle: { carry: full } } }) as Omit<WordEntry, 'id' | 'word' | 'lastLookedUp'>),
      id: 'schloss',
      word: 'Schloss',
      lastLookedUp: 0,
    } as WordEntry;
    const others = ['Haus', 'Hund', 'Katze', 'Baum', 'Tisch'].map((word, i): WordEntry => ({
      id: `o${i}`,
      word,
      language: 'German',
      pronunciation: '',
      lastLookedUp: 0,
      contexts: [{ context: '', definition: `meaning ${i}` }],
    }));
    for (const r of [0, 0.5, 0.99]) {
      const [item] = buildReviewItems([entry], [entry, ...others], () => r, new Map(), [], undefined, { lines: false });
      expect(item.target?.answer).toBe('lock');
      if (item.line) expect(item.line).toBe(LOCK_LINE);
    }
  });
});

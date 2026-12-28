import { isTicked, afterRetryMiss, afterTypeAnswer, askableTypes, carryFromLevel, isUnlocked, scoreLevel, setSpeakingOff, skillPoints, skillsForSetting, SKILL_TYPE_ROWS, wordScore, type SkillWord } from '../src/utils/skills';

const DAY = 24 * 60 * 60 * 1000;
const start = new Date(2026, 11, 3, 10).getTime();
const base = (extra: Partial<SkillWord> = {}): SkillWord => ({
  language: 'German',
  pronunciation: 'hɛʁts',
  contexts: [{ context: 'Mein Herz brennt' }],
  audio: [{}],
  ...extra,
});
const answer = (w: SkillWord, id: string, correct = true, at = start, hinted = false) => ({ ...w, ...afterTypeAnswer(w, id, correct, hinted, at) });

beforeEach(() => setSpeakingOff([]));

describe('skills', () => {
  it('fills Meaning to 50 with easy types and to 100 with hard ones', () => {
    let w = base();
    w = answer(w, 'meaning');
    expect(skillPoints(w, 'meaning')).toBe(25);
    w = answer(w, 'lyric');
    w = answer(w, 'meaning-listen');
    expect(skillPoints(w, 'meaning')).toBe(50);
    w = answer(w, 'lyric-blind');
    w = answer(w, 'meaning-ipa', true, start + DAY);
    expect(skillPoints(w, 'meaning')).toBe(100);
    expect(skillPoints(w, 'listening')).toBe(33); // 1 of its 3 types: it has only one hard type
  });

  it('scores a word as the average of its skills, leaving out Listening without a recording and Speaking when off', () => {
    let w = base({ audio: [] });
    w = answer(answer(w, 'meaning'), 'lyric');
    expect(wordScore(w)).toBe(Math.round((50 + 0 + 0) / 3));
    setSpeakingOff(['German']);
    expect(wordScore(w)).toBe(25);
  });

  it('scales a skill to the types the word can take', () => {
    // No line or audio: Writing has only Spell from IPA
    const w = answer(base({ contexts: [], audio: [] }), 'lyric-ipa');
    expect(skillPoints(w, 'writing')).toBe(100);
  });

  it('keeps a hinted right answer from ticking a type off, and a wrong one asks it again', () => {
    let w = answer(base(), 'meaning', true, start, true);
    expect(w.quizTypes).toBeUndefined();
    w = answer(w, 'meaning', false);
    expect(w.quizTypes?.meaning.correct).toBe(false);
    expect(askableTypes(w, start)[0].id).toBe('meaning');
  });

  it('unlocks Writing and Speaking once Meaning is full', () => {
    let w = base();
    expect(isUnlocked(w, 'writing')).toBe(false);
    for (const id of ['meaning', 'lyric', 'lyric-blind']) w = answer(w, id);
    w = answer(w, 'meaning-ipa', true, start + DAY);
    expect(isUnlocked(w, 'writing')).toBe(true);
    expect(askableTypes(w, start + DAY).some((t) => t.skills[0] === 'writing')).toBe(true);
  });

  it('unlocks Listening at Meaning 25% and Writing and Speaking at 50%', () => {
    const at = (level: 'Seen' | 'Recognized' | 'Recalled') => base({ skillCarry: carryFromLevel(level) });
    expect(['listening', 'writing', 'speaking'].map((k) => isUnlocked(at('Seen'), k as any))).toEqual([false, false, false]);
    expect(['listening', 'writing', 'speaking'].map((k) => isUnlocked(at('Recognized'), k as any))).toEqual([true, false, false]);
    expect(['listening', 'writing', 'speaking'].map((k) => isUnlocked(at('Recalled'), k as any))).toEqual([true, true, true]);
  });

  it('asks one hard type per skill a day', () => {
    let w = answer(answer(base(), 'meaning'), 'lyric');
    w = answer(w, 'lyric-blind');
    expect(askableTypes(w, start + 1000).some((t) => t.id === 'meaning-ipa')).toBe(false);
    expect(askableTypes(w, start + DAY).some((t) => t.id === 'meaning-ipa')).toBe(true);
  });

  it('carries old levels over without lowering them, and a missed refresh drops the word', () => {
    const known = base({ skillCarry: carryFromLevel('Known') });
    expect(wordScore(known)).toBe(100);
    expect(wordScore(base({ skillCarry: carryFromLevel('Recalled') }))).toBe(50);
    const refreshed = { ...known, refresh: { next: start, step: 0 }, history: [{ kind: 'meaning' }] };
    expect(askableTypes(refreshed, start).every((t) => t.version === 'hard')).toBe(true);
    const missed = answer(refreshed, 'lyric-typed-blind', false);
    expect(wordScore(missed)).toBeLessThan(100);
  });

  it('starts a refresh 30 days after a word reaches 100%, doubling after each one passed', () => {
    let w = base({ skillCarry: { meaning: { easy: 2, hard: 1 }, listening: { easy: 2, hard: 2 }, writing: { easy: 2, hard: 2 }, speaking: { easy: 2, hard: 2 } } });
    w = answer(w, 'meaning-ipa');
    expect(wordScore(w)).toBe(100);
    expect(w.refresh).toEqual({ step: 0, next: start + 30 * DAY });
    w = answer(w, 'meaning-ipa', true, start + 30 * DAY);
    expect(w.refresh).toEqual({ step: 1, next: start + 30 * DAY + 60 * DAY });
  });

  it('maps scores to the old level colors', () => {
    expect([0, 24, 25, 49, 50, 99, 100].map(scoreLevel)).toEqual(['Seen', 'Seen', 'Recognized', 'Recognized', 'Recalled', 'Recalled', 'Known']);
  });

  it('lists 11 rows of quiz types, pairs on one row', () => {
    expect(SKILL_TYPE_ROWS).toHaveLength(11);
    expect(SKILL_TYPE_ROWS.find((r) => r.name === 'Type in the blank')).toMatchObject({ easy: 'lyric-typed', hard: 'lyric-typed-blind' });
  });
});

describe('skillsForSetting', () => {
  const word: SkillWord = {
    language: 'German',
    pronunciation: 'hɛʁts',
    contexts: [{ context: 'Mein Herz brennt' }],
    quizTypes: { meaning: { correct: true, at: 1 }, 'lyric-blind': { correct: true, at: 1 } },
  } as SkillWord;

  it('sets a skill to 0, 50 or 100 points', () => {
    for (const value of [0, 50, 100] as const) {
      expect(skillPoints({ ...word, ...skillsForSetting(word, 'meaning', value, 0) }, 'meaning')).toBe(value);
      expect(skillPoints({ ...word, ...skillsForSetting(word, 'writing', value, 0) }, 'writing')).toBe(value);
    }
  });

  it('starts refreshes once the word is full', () => {
    let w = word;
    for (const s of ['meaning', 'listening', 'writing', 'speaking'] as const) w = { ...w, ...skillsForSetting(w, s, 100, 0) };
    expect(wordScore(w)).toBe(100);
    expect(w.refresh).toBeDefined();
    expect(skillsForSetting(w, 'meaning', 50, 0).refresh).toBeUndefined();
  });
});

describe('Rebuild the line', () => {
  it('adds to Meaning like any easy Meaning type, for a word put in place without a slip', () => {
    const word = { language: 'German', contexts: [{ context: 'Mein Herz brennt' }] } as SkillWord;
    const after = { ...word, ...afterTypeAnswer(word, 'rebuild', true, false, 0) };
    const picked = { ...word, ...afterTypeAnswer(word, 'meaning', true, false, 0) };
    expect(skillPoints(after, 'meaning')).toBeGreaterThan(0);
    expect(skillPoints(after, 'meaning')).toBe(skillPoints(picked, 'meaning'));
  });
});

describe('missed again in Once more', () => {
  it('takes points away when a word is missed again in Once more', () => {
    let w = base();
    w = answer(w, 'meaning');
    w = answer(w, 'meaning', false); // first miss: the tick is already gone
    w = answer(w, 'lyric');
    const before = skillPoints(w, 'meaning') ?? 0;
    expect(before).toBeGreaterThan(0);
    const after = { ...w, ...afterRetryMiss(w, 'meaning', start + 1) };
    expect(skillPoints(after, 'meaning') ?? 0).toBeLessThan(before);
  });

  it('on a missed typing quiz takes nothing from Meaning, its secondary skill', () => {
    let w = base();
    w = answer(w, 'meaning');
    w = answer(w, 'lyric-typed');
    const meaning = skillPoints(w, 'meaning');
    const after = { ...w, ...afterRetryMiss(w, 'lyric-typed', start + 1) };
    expect(skillPoints(after, 'meaning')).toBe(meaning);
  });

  it('on a second miss takes Writing earned only from Type in the blank, and not Meaning', () => {
    let w = base();
    w = answer(w, 'meaning');
    w = answer(w, 'lyric-typed');
    const meaning = skillPoints(w, 'meaning');
    expect(skillPoints(w, 'writing') ?? 0).toBeGreaterThan(0);
    w = { ...w, ...afterRetryMiss(w, 'lyric-typed', start + 1) };
    expect(skillPoints(w, 'writing') ?? 0).toBe(0);
    expect(skillPoints(w, 'meaning')).toBe(meaning);
    // Open again for Writing; a wrong or hinted answer leaves Meaning's tick alone
    expect(isTicked('lyric-typed', w.quizTypes?.['lyric-typed'])).toBe(false);
    w = answer(w, 'lyric-typed', false, start + 2);
    expect(skillPoints(w, 'meaning')).toBe(meaning);
    w = answer(w, 'lyric-typed', true, start + 3);
    expect(skillPoints(w, 'writing') ?? 0).toBeGreaterThan(0);
    expect(skillPoints(w, 'meaning')).toBe(meaning);
  });
});

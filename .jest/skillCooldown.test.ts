import { carryFromLevel, skillType, type Skill } from '../src/utils/skills';
import type { WordEntry } from '../src/types';
import { answerChanges, dueTypes, isDue, isSkillCoolingDown, nextDue, otherSkillsToday, PAIRED_SKILL, skillDueAt, skillRestedAt, type QuizStats } from '../src/utils/wordQuiz';
import { dueWords, tallyBySkills } from '../src/utils/reviewQuiz';
import { mergeWordEntries } from '../src/utils/wordForms';

// LYR-209: each skill has its own 4 hour cooldown. LYR-390: a quiz holds only its paired skill off for 1 hour
// (Meaning/Writing, Listening/Speaking), and Review waits the hour before asking the word again about any skill
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const now = new Date(2026, 11, 21, 15).getTime();

const word = (extra: Partial<WordEntry> = {}): WordEntry => ({
  id: 'w1',
  word: 'amour',
  language: 'fr',
  pronunciation: 'a.muʁ',
  audio: [{ url: 'https://example.com/amour.mp3' }],
  contexts: [{ context: 'Mon amour', definition: 'love', songId: 's1', translation: 'My love' }],
  lastLookedUp: 0,
  // Meaning half full, so Listening and Writing are unlocked too
  skillCarry: carryFromLevel('Recognized'),
  ...extra,
} as WordEntry);

const quizAt = (at: number, skillAt?: QuizStats['skillAt']): QuizStats => ({ streak: 0, correct: 1, wrong: 0, lastAnsweredAt: at, lastCorrectAt: at, ...(skillAt ? { skillAt } : {}) });
const skillsOf = (w: WordEntry, at: number) => [...new Set(dueTypes(w, at).map((t) => t.skills[0]))];

describe('skillRestedAt', () => {
  it('waits 4 hours on the skill asked, 1 hour on its pair, and not at all on the other pair', () => {
    for (const asked of ['meaning', 'writing', 'listening', 'speaking'] as Skill[]) {
      const quiz = quizAt(now, { [asked]: now });
      for (const s of ['meaning', 'writing', 'listening', 'speaking'] as Skill[]) {
        expect(skillRestedAt(quiz, s)).toBe(s === asked ? now + 4 * HOUR : s === PAIRED_SKILL[asked] ? now + HOUR : 0);
      }
    }
  });
  it('keeps the word from being due about any skill for an hour', () => {
    const quiz = quizAt(now, { meaning: now });
    expect(isSkillCoolingDown(quiz, 'speaking', now)).toBe(false);
    expect(skillDueAt(quiz, 'speaking')).toBe(now + HOUR);
    expect(skillDueAt(quiz, 'meaning')).toBe(now + 4 * HOUR);
    expect(skillDueAt(undefined, 'speaking')).toBe(0);
  });
  it('keeps a skill on its own cooldown after another skill is asked', () => {
    const quiz = quizAt(now, { meaning: now - 2 * HOUR, listening: now });
    expect(skillRestedAt(quiz, 'meaning')).toBe(now + 2 * HOUR);
    expect(skillRestedAt(quiz, 'listening')).toBe(now + 4 * HOUR);
    expect(skillRestedAt(quiz, 'speaking')).toBe(now + HOUR);
    expect(skillRestedAt(quiz, 'writing')).toBe(now - HOUR);
  });
  it('cools every skill 4 hours for a word last answered before skills had their own times', () => {
    const quiz = quizAt(now);
    for (const s of ['meaning', 'listening', 'writing', 'speaking'] as Skill[]) expect(skillRestedAt(quiz, s)).toBe(now + 4 * HOUR);
  });
  it('is rested for a word never quizzed', () => {
    expect(isSkillCoolingDown(undefined, 'meaning', now)).toBe(false);
  });
});

describe('due with per-skill cooldowns', () => {
  it('is due again an hour after a quiz, about the skills not asked', () => {
    const w = word();
    expect(skillsOf(w, now)).toContain('meaning');
    expect(skillsOf(w, now)).toContain('listening');
    const asked = word({ quiz: quizAt(now, { meaning: now }) });
    expect(isDue(asked, now + 30 * MIN)).toBe(false);
    expect(isDue(asked, now + HOUR)).toBe(true);
    expect(skillsOf(asked, now + HOUR)).not.toContain('meaning');
    expect(skillsOf(asked, now + HOUR)).toContain('listening');
    expect(skillsOf(asked, now + 4 * HOUR)).toContain('meaning');
  });
  it('leaves the word out of a Meaning-only review while Meaning cools down', () => {
    const asked = word({ quiz: quizAt(now, { meaning: now }) });
    expect(dueWords([asked], now + 2 * HOUR, [asked], ['meaning'])).toHaveLength(0);
    expect(dueWords([asked], now + 2 * HOUR, [asked], ['listening'])).toHaveLength(1);
  });
  it('counts only rested skills in the review picker tally', () => {
    const asked = word({ quiz: quizAt(now, { meaning: now }) });
    const row = tallyBySkills([asked], now + 2 * HOUR).fr;
    const masks = row.flatMap((n, mask) => (n ? [mask] : []));
    expect(masks).toHaveLength(1);
    expect(masks[0] & 1).toBe(0);
  });
});

describe('answerChanges', () => {
  it('marks the skill the quiz type belongs to', () => {
    const w = word();
    const after = answerChanges(w, 'meaning', true, now, 1, false, 'meaning-listen');
    expect(skillType('meaning-listen')?.skills[0]).toBe('listening');
    expect(after.quiz?.skillAt).toEqual({ listening: now });
    expect(after.quiz?.lastAnsweredAt).toBe(now);
    const later = answerChanges({ ...w, ...after }, 'meaning', false, now + 2 * HOUR, 1, false, 'meaning');
    expect(later.quiz?.skillAt).toEqual({ listening: now, meaning: now + 2 * HOUR });
  });
});

describe('nextDue', () => {
  it('names the skill that rests first', () => {
    const asked = word({ quiz: quizAt(now, { meaning: now }) });
    const next = nextDue(asked, now);
    expect(next?.at).toBe(now + HOUR);
    expect(next?.skill).not.toBe('meaning');
  });
});

describe('otherSkillsToday', () => {
  it('lists the other skills quizzed earlier today, oldest first', () => {
    const quiz = quizAt(now, { writing: now - HOUR, meaning: now - 3 * HOUR, listening: now });
    expect(otherSkillsToday(quiz, 'listening', now)).toEqual(['meaning', 'writing']);
  });
  it('leaves out Speaking said right after the answer (LYR-390)', () => {
    const quiz = quizAt(now, { meaning: now, speaking: now + 5000 });
    expect(otherSkillsToday(quiz, 'meaning', now + 6000)).toEqual([]);
  });
  it('leaves out yesterday', () => {
    const quiz = quizAt(now, { meaning: now - 20 * HOUR, listening: now });
    expect(otherSkillsToday(quiz, 'listening', now)).toEqual([]);
  });
});

describe('merging two forms', () => {
  it('keeps each skill’s latest quiz', () => {
    const a = word({ id: 'a', quiz: quizAt(now, { meaning: now, writing: now - 5 * HOUR }) });
    const b = word({ id: 'b', word: 'amours', quiz: quizAt(now - HOUR, { writing: now - HOUR }) });
    expect(mergeWordEntries(a, b).quiz?.skillAt).toEqual({ meaning: now, writing: now - HOUR });
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';
import { cefrProgress, cefrSkills } from '../src/utils/cefr';
import { answersToStep, closerLabel, nextLevel, nextLevelKind, offeredLevel, reachEndText, readyLabel, savedTarget, targetProgress, wordsLeftLabel, type NextLevel } from '../src/utils/levelReview';
import { afterTypeAnswer, easyChanges } from '../src/utils/skills';
import { reviewSnapshot } from '../src/utils/reviewProgress';
import { dueTypes, QUIZ_RULES } from '../src/utils/wordQuiz';

const now = new Date(2026, 11, 28, 12).getTime();
const HOUR = 3600000;
const src = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');

// A German word with a line, a meaning and an IPA; `carry` is each skill's 25-point steps so far
const word = (id: string, carry: Record<string, [number, number]> = {}, extra: any = {}) =>
  ({
    id,
    word: id,
    language: 'de',
    pronunciation: 'a',
    lastLookedUp: 0,
    contexts: [{ context: `das ${id} hier`, definition: `thing ${id}` }],
    skillCarry: Object.fromEntries(Object.entries(carry).map(([s, [easy, hard]]) => [s, { easy, hard }])),
    ...extra,
  }) as any;
// With a recording, so Listening counts
const heard = { audio: [{ url: 'a.mp3' }] };
const full: [number, number] = [2, 2];
const many = (n: number, name: string, carry: Record<string, [number, number]>, extra: any = {}) => Array.from({ length: n }, (_, i) => word(`${name}${i}`, carry, extra));
// Speaking whole, at a quarter of a word (25 points), at three quarters (75) or at nothing
const known = (n: number) => many(n, 'known', { meaning: full, speaking: full });
const near = (n: number, extra: any = {}) => many(n, 'near', { meaning: full, speaking: [1, 0] }, extra);
const nearWhole = (n: number) => many(n, 'whole', { meaning: full, speaking: [2, 1] });
const far = (n: number) => many(n, 'far', { meaning: full });
const speaking = (words: any[]) => cefrProgress(words, 'de', 'speaking');
const answeredAt = (at: number, skill = 'speaking') => ({ quiz: { streak: 0, correct: 1, wrong: 0, lastAnsweredAt: at, skillAt: { [skill]: at } } });

describe('Reach the next level (LYR-591)', () => {
  it('counts right answers, a quarter of a word each, to the rounded step', () => {
    // German reaches A0.1 at 65 words
    expect(answersToStep(speaking(known(64)))).toBe(2);
    expect(answersToStep(speaking(known(62)))).toBe(10);
  });

  it('asks every due word that can count', () => {
    const words = [...far(5), ...known(60), ...near(10)];
    const review = nextLevel(speaking(words), words, now)!;
    expect(review).toMatchObject({ language: 'de', skill: 'speaking', goal: 'A0.1' });
    expect(review).toMatchObject({ goalWords: 65, wordsLeft: 2, answers: 8 });
    expect(review.wordIds).toHaveLength(15);
    expect(wordsLeftLabel({ goal: 'A0.1', wordsLeft: 3 })).toBe('3 words to A0.1');
    expect(wordsLeftLabel({ goal: 'A0.1', wordsLeft: 1 })).toBe('1 word to A0.1');
  });

  it("a word from 0 counts a quarter at its first right answer, and half if that one is quick", () => {
    const words = [...known(64), ...far(1)];
    const review = nextLevel(speaking(words), words, now)!;
    expect(nextLevelKind(review)).toBe('closer');
    expect(review.wordIds).toEqual(['far0']);
    const w = words[64];
    const type = dueTypes(w, now, ['speaking'])[0].id;
    const answered = { ...w, ...afterTypeAnswer(w, type, true, false, now) };
    const quick = { ...answered, ...easyChanges(w, answered, type, now).changes };
    const target = { language: 'de', skill: 'speaking' as const, goal: 'A0.1', goalWords: 65 };
    expect(targetProgress(target, [...words.slice(0, 64), answered])).toEqual({ reached: false, wordsLeft: 1, answers: 1, known: 64.25 });
    expect(targetProgress(target, [...words.slice(0, 64), quick])).toEqual({ reached: true, wordsLeft: 0, answers: 0, known: 64.5 });
  });

  it('really reaches the step once enough of its words are answered right', () => {
    const words = [...known(60), ...near(4), ...nearWhole(4)];
    const { wordIds: every, answers } = nextLevel(speaking(words), words, now)!;
    const wordIds = every.slice(0, answers);
    const answered = words.map((w) => (wordIds.includes(w.id) ? { ...w, ...afterTypeAnswer(w, dueTypes(w, now, ['speaking'])[0].id, true, false, now) } : w));
    expect(speaking(words).step.label).toBe('A0');
    expect(speaking(answered).step.label).toBe('A0.1');
    const short = words.map((w) => (w.id !== wordIds[0] ? answered.find((a) => a.id === w.id)! : w));
    expect(speaking(short).step.label).toBe('A0');
  });

  it('is there however far the step is, and gets closer when the due words are too few to reach it', () => {
    const farOff = [...known(40), ...near(60)];
    const reach = nextLevel(speaking(farOff), farOff, now)!;
    expect(reach).toMatchObject({ wordsLeft: 10, answers: 38 });
    expect(nextLevelKind(reach)).toBe('reach');
    const few = [...known(40), ...near(10), ...far(5)];
    const closer = nextLevel(speaking(few), few, now)!;
    expect(closer).toMatchObject({ closer: 3.75, from: 42.5 });
    expect(closer.wordIds).toHaveLength(15);
    expect(nextLevelKind(closer)).toBe('closer');
    const none = known(62);
    const rest = nextLevel(speaking(none), none, now)!;
    expect(nextLevelKind(rest)).toBe('rest');
    expect(rest.readyAt).toBeUndefined();
  });

  it('reaches the step with exactly as many due words as it takes, and not with one fewer', () => {
    // 60 whole words: 18 quarters to 64.5
    const kind = (n: number) => {
      const words = [...known(60), ...far(n)];
      return nextLevelKind(nextLevel(speaking(words), words, now)!);
    };
    expect(kind(18)).toBe('reach');
    expect(kind(17)).toBe('closer');
  });

  it("leaves out words whose skill is locked, and forms that don't count past their word", () => {
    const locked = [...known(62), ...many(3, 'locked', { speaking: [1, 0] })];
    expect(nextLevel(speaking(locked), locked, now)!.wordIds).toEqual([]);
    const forms = [...known(64), ...many(3, 'form', { meaning: full, speaking: [1, 0] }, { baseId: 'known0' })];
    expect(nextLevel(speaking(forms), forms, now)!.wordIds).toEqual([]);
    // Two forms of one word count once between them
    const base = word('base', { meaning: full });
    const pair = [...known(63), base, ...many(2, 'form', { meaning: full, speaking: [1, 0] }, { baseId: 'base' })];
    expect(nextLevel(speaking(pair), pair, now)).toMatchObject({ closer: 0.25 });
  });

  it('says when the next words are ready while they all rest, near or far from the step', () => {
    const resting = [...many(1, 'late', { meaning: full, speaking: [1, 0] }, answeredAt(now)), ...near(1, answeredAt(now - HOUR))];
    for (const words of [[...known(64), ...resting], [...known(20), ...resting]]) {
      const rest = nextLevel(speaking(words), words, now)!;
      expect(rest.wordIds).toEqual([]);
      expect(rest.readyAt).toBe(now - HOUR + QUIZ_RULES.cooldownMs);
      expect(nextLevel(speaking(words), words, rest.readyAt!)!.wordIds).toEqual(['near0']);
    }
    expect(readyLabel(now + 3 * HOUR, now)).toBe('in 3 hours');
    expect(readyLabel(now + 20 * 60000, now)).toBe('in 20 min');
    expect(readyLabel(now + HOUR, now)).toBe('in 1 hour');
    expect(readyLabel(now + 20 * HOUR, now)).toBe('tomorrow');
  });

  it('says how much closer a review got once the due words ran out', () => {
    const target = { language: 'es', skill: 'meaning' as const, goal: 'A0.5', goalWords: 250, from: 219 };
    const next = { readyAt: now + 4 * HOUR } as NextLevel;
    expect(reachEndText(target, { wordsLeft: 28, known: 222.5 }, 14, next, now)).toEqual({
      title: '3.5 words closer to A0.5',
      detail: '28 words to go. All 14 due words are done, and more are ready in 4 hours.',
    });
    expect(reachEndText(target, { wordsLeft: 30, known: 220 }, 4, null, now).title).toBe('1 word closer to A0.5');
    expect(reachEndText(target, { wordsLeft: 31, known: 219 }, 1, null, now)).toEqual({ title: '31 words to A0.5', detail: 'The due word is done.' });
    expect(closerLabel(3.75)).toBe('3.8');
  });

  it('for the average counts every skill, so it takes more answers', () => {
    const all = { meaning: full, listening: full, writing: full, speaking: full };
    const words = [...many(64, 'known', all, heard), ...many(10, 'next', {}, heard)];
    const { average, skills } = cefrSkills(words, 'de');
    expect(answersToStep(average)).toBe(2 * skills.length);
    const { wordIds } = nextLevel(average, words, now)!;
    const answered = words.map((w) => (wordIds.includes(w.id) ? { ...w, ...afterTypeAnswer(w, dueTypes(w, now)[0].id, true, false, now) } : w));
    expect(cefrSkills(answered, 'de').average.step.label).toBe('A0.1');
  });

  it("asks only the pool's words", () => {
    const words = [...known(64), ...far(3)];
    expect(nextLevel(speaking(words), words, now, words.filter((w) => w.id === 'far2'))!.wordIds).toEqual(['far2']);
    expect(nextLevel(speaking(words), words, now, [])!.wordIds).toEqual([]);
  });

  it('Review setup goes for the nearest of the ticked languages and skills, one in reach first', () => {
    const r = (language: string, skill: any, n: number, extra: Partial<NextLevel> = {}): NextLevel => ({ language, skill, goal: 'A1', goalWords: 9, wordsLeft: n, answers: n, wordIds: ['a'], closer: n, reaches: true, ...extra });
    const levels = [r('fr', 'speaking', 11), r('de', 'writing', 4), r('de', 'speaking', 2), r('pt', 'meaning', 1, { reaches: false }), r('ko', 'meaning', 1, { wordIds: [], reaches: false }), r('fr', 'average', 1)];
    const every = ['meaning', 'listening', 'writing', 'speaking'] as const;
    const name = (n?: NextLevel) => n && `${n.language} ${n.skill}`;
    expect(name(offeredLevel(levels, [], every))).toBe('de speaking');
    expect(name(offeredLevel(levels, ['fr'], every))).toBe('fr speaking');
    expect(name(offeredLevel(levels, [], ['writing']))).toBe('de writing');
    expect(name(offeredLevel(levels, ['pt', 'ko'], every))).toBe('pt meaning');
    expect(name(offeredLevel(levels, ['ko'], every))).toBe('ko meaning');
    expect(offeredLevel(levels, ['it'], every)).toBeUndefined();
  });

  it("Review setup shows the one ticked skill's level in each language's row", () => {
    const session = src('components/ReviewSession.tsx');
    expect(session).toContain("skillsPicked.length === 1 ? skillsPicked[0] : 'meaning'");
    expect(session).toContain('cefrProgress(allWords, l, levelSkill, knownLists)');
  });

  it('goes on until the step after a reload too', () => {
    const until = { language: 'de', skill: 'speaking' as const, goal: 'A0.1', goalWords: 65, from: 62.25 };
    const snap = reviewSnapshot([{ entry: { id: 'a', language: 'de' } }], [], {}, 0, undefined, ['speaking'], undefined, until);
    expect(savedTarget(JSON.parse(JSON.stringify(snap)).until)).toEqual(until);
    // Kept by the version before
    const { from, ...older } = until;
    expect(savedTarget(older)).toEqual(older);
    expect(savedTarget({ ...until, skill: 'reading' })).toBeUndefined();
    expect(savedTarget(undefined)).toBeUndefined();
    expect(readFileSync(join(__dirname, '../App.tsx'), 'utf8')).toContain('past, skills, until, behind, resume: true');
    expect(src('navigation/reviewHandoff.ts')).toContain('until: review.until, resume: true');
    expect(src('components/HostedReviewPane.tsx')).toContain('until={review.until}');
  });

  it('is on the level card and over the start buttons, and goes back to the usual setup', () => {
    expect(src('components/ProgressStats.tsx')).toContain('<NextLevelAction next={nextLevels?.[nextLevelKey(p)]} onStart={onLeave} />');
    const session = src('components/ReviewSession.tsx');
    expect(session.indexOf('<NextLevelStrip')).toBeGreaterThan(0);
    expect(session.indexOf('<NextLevelStrip')).toBeLessThan(session.indexOf('<GoalButton'));
    expect(session).toContain('if (props.resume || props.toSetup) return');
    expect(src('components/HostedReviewPane.tsx')).toContain('toSetup={!!review.setup}');
    // It opens at its first quiz, so All | Songs | Books | Snippets is hidden from the start
    expect(src('screens/LearnScreen.tsx').match(/isReviewStarted\(reviewStatus, !!\(hostedReview\??\.resume \|\| hostedReview\??\.startSize\)\)/g)).toHaveLength(2);
    expect(src('navigation/levelReview.ts')).toContain('setup: () => sourceReviewSetup(source, useStore.getState())');
  });
});

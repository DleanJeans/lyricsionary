import { readFileSync } from 'fs';
import { join } from 'path';
import { cefrProgress, cefrSkills } from '../src/utils/cefr';
import { answersToStep, isStepClose, nextLevel, offeredLevelReviews, restLabel, savedTarget, targetProgress, wordsLeftLabel, type LevelReview } from '../src/utils/levelReview';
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
// Speaking whole, or one right answer from half a word (25 points) or from a whole one (75)
const known = (n: number) => many(n, 'known', { meaning: full, speaking: full });
const near = (n: number, extra: any = {}) => many(n, 'near', { meaning: full, speaking: [1, 0] }, extra);
const nearWhole = (n: number) => many(n, 'whole', { meaning: full, speaking: [2, 1] });
const far = (n: number) => many(n, 'far', { meaning: full });
const speaking = (words: any[]) => cefrProgress(words, 'de', 'speaking');
const answeredAt = (at: number, skill = 'speaking') => ({ quiz: { streak: 0, correct: 1, wrong: 0, lastAnsweredAt: at, skillAt: { [skill]: at } } });

describe('Reach the next level (LYR-591)', () => {
  it('counts right answers, half a word each, to the rounded step', () => {
    // German reaches A0.1 at 65 words
    expect(answersToStep(speaking(known(64)))).toBe(1);
    expect(answersToStep(speaking(known(62)))).toBe(5);
    expect(isStepClose(speaking(known(55)))).toBe(true);
    expect(isStepClose(speaking(known(54)))).toBe(false);
  });

  it('asks every due word that can count, the ones any right answer makes count first', () => {
    const words = [...far(5), ...known(62), ...near(10)];
    const review = nextLevel(speaking(words), words, now)!.review!;
    expect(review).toMatchObject({ language: 'de', skill: 'speaking', goal: 'A0.1' });
    expect(review).toMatchObject({ goalWords: 65, wordsLeft: 3, answers: 5 });
    expect(review.wordIds).toHaveLength(15);
    expect(review.wordIds.slice(0, 10).every((id) => id.startsWith('near'))).toBe(true);
    expect(review.wordIds.slice(10).every((id) => id.startsWith('far'))).toBe(true);
    expect(wordsLeftLabel(review)).toBe('3 words to A0.1');
    expect(wordsLeftLabel({ goal: 'A0.1', wordsLeft: 1 })).toBe('1 word to A0.1');
  });

  it("a word from 0 doesn't count at its first right answer, unless that one is quick", () => {
    const words = [...known(64), ...far(1)];
    const { review } = nextLevel(speaking(words), words, now)!;
    expect(review!.wordIds).toEqual(['far0']);
    const w = words[64];
    const type = dueTypes(w, now, ['speaking'])[0].id;
    const answered = { ...w, ...afterTypeAnswer(w, type, true, false, now) };
    const quick = { ...answered, ...easyChanges(w, answered, type, now).changes };
    const target = { language: 'de', skill: 'speaking' as const, goal: 'A0.1', goalWords: 65 };
    expect(targetProgress(target, [...words.slice(0, 64), answered])).toEqual({ reached: false, wordsLeft: 1, answers: 1 });
    expect(targetProgress(target, [...words.slice(0, 64), quick])).toEqual({ reached: true, wordsLeft: 0, answers: 0 });
  });

  it('really reaches the step once enough of its words are answered right', () => {
    const words = [...known(61), ...near(4), ...nearWhole(4)];
    const { wordIds: every, answers } = nextLevel(speaking(words), words, now)!.review!;
    const wordIds = every.slice(0, answers);
    const answered = words.map((w) => (wordIds.includes(w.id) ? { ...w, ...afterTypeAnswer(w, dueTypes(w, now, ['speaking'])[0].id, true, false, now) } : w));
    expect(speaking(words).step.label).toBe('A0');
    expect(speaking(answered).step.label).toBe('A0.1');
    const short = words.map((w) => (w.id !== wordIds[0] ? answered.find((a) => a.id === w.id)! : w));
    expect(speaking(short).step.label).toBe('A0');
  });

  it('is offered however far the step is, once there are enough due words to reach it', () => {
    const farOff = [...known(40), ...near(60)];
    expect(nextLevel(speaking(farOff), farOff, now)!.review).toMatchObject({ wordsLeft: 25, answers: 49 });
    const few = [...known(40), ...near(10), ...far(5)];
    expect(nextLevel(speaking(few), few, now)).toBeNull();
    const none = known(62);
    expect(nextLevel(speaking(none), none, now)).toBeNull();
  });

  it("leaves out words whose skill is locked, and forms that don't count past their word", () => {
    const locked = [...known(64), ...many(3, 'locked', { speaking: [1, 0] })];
    expect(nextLevel(speaking(locked), locked, now)).toBeNull();
    const forms = [...known(64), ...many(3, 'form', { meaning: full, speaking: [1, 0] }, { baseId: 'known0' })];
    expect(nextLevel(speaking(forms), forms, now)).toBeNull();
    // Two forms of one word count once between them
    const base = word('base', { meaning: full });
    const pair = [...known(64).slice(0, 63), base, ...many(2, 'form', { meaning: full, speaking: [1, 0] }, { baseId: 'base' })];
    expect(nextLevel(speaking(pair), pair, now)).toBeNull();
  });

  it('says when the words are ready while they rest', () => {
    const words = [...known(64), ...near(1, answeredAt(now - HOUR))];
    const { rest } = nextLevel(speaking(words), words, now)!;
    expect(rest!.readyAt).toBe(now - HOUR + QUIZ_RULES.cooldownMs);
    expect(restLabel(rest!, now)).toBe('Ready in 3 hours');
    expect(restLabel({ ...rest!, readyAt: now + 20 * 60000 }, now)).toBe('Ready in 20 min');
    expect(restLabel({ ...rest!, readyAt: now + HOUR }, now)).toBe('Ready in 1 hour');
    expect(restLabel({ ...rest!, readyAt: now + 20 * HOUR }, now)).toBe('Ready tomorrow');
    const later = nextLevel(speaking(words), words, rest!.readyAt)!;
    expect(later.review?.wordIds).toEqual(['near0']);
  });

  it('for the average counts every skill, so it takes more answers', () => {
    const all = { meaning: full, listening: full, writing: full, speaking: full };
    const words = [...many(64, 'known', all, heard), ...many(10, 'next', { meaning: [1, 0] }, heard)];
    const { average, skills } = cefrSkills(words, 'de');
    expect(answersToStep(average)).toBe(skills.length);
    const { wordIds } = nextLevel(average, words, now)!.review!;
    const answered = words.map((w) => (wordIds.includes(w.id) ? { ...w, ...afterTypeAnswer(w, dueTypes(w, now)[0].id, true, false, now) } : w));
    expect(cefrSkills(answered, 'de').average.step.label).toBe('A0.1');
  });

  it("asks only the pool's words", () => {
    const words = [...known(64), ...near(3)];
    expect(nextLevel(speaking(words), words, now, words.filter((w) => w.id === 'near2'))!.review!.wordIds).toEqual(['near2']);
    expect(nextLevel(speaking(words), words, now, [])).toBeNull();
  });

  it('Review setup offers the nearest of the ticked languages and skills, one for each language', () => {
    const r = (language: string, skill: any, n: number): LevelReview => ({ language, skill, goal: 'A1', goalWords: 9, wordsLeft: n, answers: n, wordIds: ['a'] });
    const reviews = [r('fr', 'speaking', 11), r('de', 'writing', 4), r('de', 'speaking', 1), r('pt', 'meaning', 3)];
    const every = ['meaning', 'listening', 'writing', 'speaking'] as const;
    const names = (list: LevelReview[]) => list.map((x) => `${x.language} ${x.skill}`);
    expect(names(offeredLevelReviews(reviews, [], every))).toEqual(['de speaking', 'pt meaning', 'fr speaking']);
    expect(names(offeredLevelReviews(reviews, ['fr'], every))).toEqual(['fr speaking']);
    expect(names(offeredLevelReviews(reviews, [], ['writing']))).toEqual(['de writing']);
    expect(offeredLevelReviews(reviews, ['it'], every)).toEqual([]);
  });

  it('goes on until the step after a reload too', () => {
    const until = { language: 'de', skill: 'speaking' as const, goal: 'A0.1', goalWords: 65 };
    const snap = reviewSnapshot([{ entry: { id: 'a', language: 'de' } }], [], {}, 0, undefined, ['speaking'], undefined, until);
    expect(savedTarget(JSON.parse(JSON.stringify(snap)).until)).toEqual(until);
    expect(savedTarget({ ...until, skill: 'reading' })).toBeUndefined();
    expect(savedTarget(undefined)).toBeUndefined();
    expect(readFileSync(join(__dirname, '../App.tsx'), 'utf8')).toContain('past, skills, until, behind, resume: true');
    expect(src('navigation/reviewHandoff.ts')).toContain('until: review.until, resume: true');
    expect(src('components/HostedReviewPane.tsx')).toContain('until={review.until}');
  });

  it('is on the level card and over the start buttons, and goes back to the usual setup', () => {
    expect(src('components/ProgressStats.tsx')).toContain('<NextLevelAction next={nextLevels[nextLevelKey(p)]} onStart={onLeave} />');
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

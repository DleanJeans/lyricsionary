import { readFileSync } from 'fs';
import { join } from 'path';
import { cefrOfSkills, cefrProgress, cefrSkills } from '../src/utils/cefr';
import { answersToStep, closerLabel, nextLevel, nextLevelKind, offeredLevel, reachEndText, readyLabel, savedTarget, levelSkillLabel, targetProgress, targetSkills, withUnsaved, wordsLeftLabel, type NextLevel } from '../src/utils/levelReview';
import { afterTypeAnswer, answerGain, easyChanges, type Skill } from '../src/utils/skills';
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
    expect(targetProgress(target, [...words.slice(0, 64), answered])).toEqual({ reached: false, wordsLeft: 1, answers: 1, known: 64.25, points: 25, fraction: 64.25 / 64.5 });
    expect(targetProgress(target, [...words.slice(0, 64), quick])).toEqual({ reached: true, wordsLeft: 0, answers: 0, known: 64.5, points: 0, fraction: 1 });
  });

  it('counts the points left and fills the bar over the step alone', () => {
    // German A0.1 starts at 0 words and is reached at 65; A0.2 at 130
    const target = { language: 'de', skill: 'speaking' as const, goal: 'A0.2', goalWords: 130 };
    expect(targetProgress(target, known(65))).toMatchObject({ points: 6450, fraction: 0.5 / 65 });
    expect(targetProgress(target, known(97))).toMatchObject({ points: 3250, fraction: 0.5 });
    expect(targetProgress(target, known(130))).toMatchObject({ points: 0, fraction: 1 });
    // Words lost on the way leave the bar empty, not below it
    expect(targetProgress(target, known(10)).fraction).toBe(0);
  });

  it('starts the bar empty where the review started', () => {
    const target = { language: 'de', skill: 'speaking' as const, goal: 'A0.1', goalWords: 65, from: 45 };
    expect(targetProgress(target, known(45)).fraction).toBe(0);
    expect(targetProgress(target, known(55)).fraction).toBeCloseTo(10 / 19.5);
    expect(targetProgress(target, known(65)).fraction).toBe(1);
  });

  it('shows the step header: flag, skill, points counting down, the bar between the steps and the words to go', () => {
    const review = src('components/ReviewSession.tsx');
    expect(review).toContain('flag={getFlagForLanguage(until.language)}');
    expect(review).toContain('skill={levelSkillLabel(until.skill)}');
    expect(review).toContain('from={cefrStep(cefrScale(until.language), until.goalWords - 1).label}');
    expect(review).toContain('points={toStep.points}');
    const header = src('components/StepHeader.tsx');
    expect(header).toContain('<CountUpText style={styles.number} value={points} format={number} />');
    expect(header).toContain("'words'} to go");
    // The quizzes to go on the left, the words to go on the right
    expect(review).toContain('quizzesLeft={toStep.answers}');
    expect(header).toContain('value={quizzesLeft} format={quizzesToGo}');
    expect(header).toContain("toGo: { marginLeft: 'auto' }");
    // The quiz type is on the left, in the middle only for quizzes drawn there
    expect(header).toContain('quiz.centered && styles.quizCentered');
    expect(review).toContain('const centeredQuiz = !!(speak || listen || ipa) || (!!isWide && !typedAnswer);');
    expect(levelSkillLabel('average')).toBe('Average');
    expect(levelSkillLabel('meaning')).toBe('Meaning');
  });

  it('keeps an answer counted after Next, until it is saved to its word', () => {
    const word = (at?: number) => ({ id: 'a', quiz: at === undefined ? undefined : { lastAnsweredAt: at } }) as any;
    const after = word(200);
    const unsaved = new Map([['a', after]]);
    expect(withUnsaved([word()], unsaved)[0]).toBe(after);
    expect(withUnsaved([word(100)], unsaved)[0]).toBe(after);
    // Saved, a moment later than it was answered
    const saved = word(201);
    expect(withUnsaved([saved], unsaved)[0]).toBe(saved);
    // Don't count shows the word as it was, which takes the answer out again
    const before = word(100);
    expect(withUnsaved([before], new Map([['a', before]]))[0]).toBe(before);
    expect(src('components/ReviewSession.tsx')).toContain('targetProgress(until, withUnsaved(words, answeredWords.current), knownLists)');
  });

  it("says what a right answer to the quiz is worth, less its hints", () => {
    const w = word('neu', {}, heard);
    // One skill for Pick the meaning; Meaning from audio adds to two, Listening scaled to the types it has
    expect(answerGain(w, 'meaning', 0, 25, now)).toBe(25);
    expect(answerGain(w, 'meaning-listen', 0, 25, now)).toBe(58);
    expect(answerGain(w, 'meaning', 1, 10, now)).toBe(10);
    // Ticked off already: nothing more
    expect(answerGain({ ...w, ...afterTypeAnswer(w, 'meaning', true, false, now) }, 'meaning', 0, 25, now)).toBe(0);
    expect(src('components/ReviewSession.tsx')).toContain('<HeaderWorth points={typeTag.skillWorth}');
    const header = src('components/StepHeader.tsx');
    expect(header).toContain('<WorthPill points={pillPoints} />');
    // A right answer flies the pill into the number, which counts down once it lands
    expect(header).toContain('<FlyingWorth points={pillPoints} flight={flight}');
    expect(src('components/ReviewSession.tsx')).toContain('right={answered ? answers[index] : undefined}');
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

  it("Review setup goes for the nearest of the ticked languages' levels, one in reach first", () => {
    const r = (language: string, n: number, extra: Partial<NextLevel> = {}): NextLevel => ({ language, skill: 'speaking', goal: 'A1', goalWords: 9, wordsLeft: n, answers: n, wordIds: ['a'], closer: n, reaches: true, ...extra });
    const levels = [r('fr', 11), r('de', 2), r('pt', 1, { reaches: false }), r('ko', 1, { wordIds: [], reaches: false })];
    const name = (picked: string[]) => offeredLevel(levels, picked)?.language;
    expect(name([])).toBe('de');
    expect(name(['fr'])).toBe('fr');
    expect(name(['pt', 'ko'])).toBe('pt');
    expect(name(['ko'])).toBe('ko');
    expect(name(['it'])).toBeUndefined();
  });

  it("Review setup's rows show the ticked skill's level, or the average of the ticked ones", () => {
    const words = [...many(60, 'a', { meaning: full, writing: full, speaking: [1, 0] }), ...many(40, 'b', { meaning: full })];
    const of = (...skills: Skill[]) => cefrOfSkills(words, 'de', skills);
    expect(of('meaning')).toMatchObject({ skill: 'meaning', mastered: 100 });
    expect(of('speaking')).toMatchObject({ skill: 'speaking', mastered: 15 });
    expect(of('meaning', 'writing')).toMatchObject({ skill: 'average', skills: ['meaning', 'writing'], mastered: 80 });
    expect(of('writing', 'speaking')).toMatchObject({ mastered: 38, parts: { whole: 30, partial: 7.5 } });
    // All four are the average the level card shows
    expect(of('meaning', 'listening', 'writing', 'speaking')).toEqual(cefrSkills(words, 'de').average);
    expect(of()).toEqual(of('meaning'));
    const session = src('components/ReviewSession.tsx');
    expect(session).toContain('cefrOfSkills(allWords, l, skillsPicked, knownLists)');
    // The strip goes for the same levels as the rows show
    expect(session).toContain('Object.values(levels)');
  });

  it('a review for the average of some skills asks and counts only those', () => {
    const all = { meaning: full, writing: full };
    const words = [...many(64, 'known', all), ...many(4, 'next', { meaning: full, writing: [1, 0] }), ...many(3, 'said', { ...all, speaking: [1, 0] })];
    const p = cefrOfSkills(words, 'de', ['meaning', 'writing']);
    const next = nextLevel(p, words, now)!;
    expect(next.skills).toEqual(['meaning', 'writing']);
    expect(targetSkills(next)).toEqual(['meaning', 'writing']);
    expect(next.wordIds.every((id) => id.startsWith('next'))).toBe(true);
    expect(next.wordIds).toHaveLength(4);
    // Each takes Writing from 25 to 63 points (fewer of its quiz types suit these words), in one of two skills
    expect(next.closer).toBeCloseTo((4 * 0.38) / 2);
    const answered = words.map((w) => (w.id === 'next0' ? { ...w, ...afterTypeAnswer(w, dueTypes(w, now, ['meaning', 'writing'])[0].id, true, false, now) } : w));
    expect(targetProgress(next, answered).known - next.from!).toBeCloseTo(0.38 / 2);
    const target = { language: 'de', skill: 'average' as const, skills: next.skills, goal: next.goal, goalWords: next.goalWords, from: next.from };
    expect(savedTarget(JSON.parse(JSON.stringify(target)))).toEqual(target);
    // The average of all has no list, so every skill is asked
    expect(targetSkills(nextLevel(cefrSkills(words, 'de').average, words, now)!)).toBeUndefined();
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

  it('is on the level card and over the skill selector, and goes back to the usual setup', () => {
    expect(src('components/ProgressStats.tsx')).toContain('<NextLevelAction next={nextLevels?.[nextLevelKey(p)]} onStart={onLeave} />');
    const session = src('components/ReviewSession.tsx');
    // Beside the languages it's over the skills; in one column, under them and the folded options (LYR-652)
    expect(session).toContain('<NextLevelStrip');
    expect(session).toMatch(/\{nextLevel\(6\)\}\s*\{skillOptions\}/);
    expect(session.indexOf('{nextLevel(0)}')).toBeGreaterThan(session.indexOf('<Collapse open={optionsOpen}>'));
    expect(session).toContain('if (props.resume || props.toSetup) return');
    expect(src('components/HostedReviewPane.tsx')).toContain('toSetup={!!review.setup}');
    // It opens at its first quiz, so All | Songs | Books | Snippets is hidden from the start
    expect(src('screens/LearnScreen.tsx').match(/isReviewStarted\(reviewStatus, !!\(hostedReview\??\.resume \|\| hostedReview\??\.startSize\)\)/g)).toHaveLength(2);
    expect(src('navigation/levelReview.ts')).toContain('setup: () => sourceReviewSetup(source, useStore.getState())');
  });
});

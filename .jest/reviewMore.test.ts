import { readFileSync } from 'fs';
import { join } from 'path';
import { answeredDueCounts, countsToday, goalRound, goalRoundText, goalsMetBy, languageGoals, type LanguageGoal } from '../src/utils/reviewGoal';
import { gainDetail, levelMoves, MAX_SOURCE_GAINS, sourceGains } from '../src/utils/reviewGains';
import { songSavedWords } from '../src/utils/songSavedWords';
import { chapterWords, offerWarmUp, readWarmUps } from '../src/utils/warmUp';
import { dueTypes } from '../src/utils/wordQuiz';
import { cancelReviewLabel } from '../src/utils/reviewBar';

const now = new Date(2026, 11, 25, 12).getTime();
const DAY = 86400000;
const word = (id: string, extra: any = {}) => ({ id, word: id, language: 'fr', pronunciation: '', contexts: [], lastLookedUp: 0, ...extra }) as any;
const answered = (...at: number[]) => at.map((t) => ({ at: t, kind: 'meaning', correct: true }));
const goal = (extra: Partial<LanguageGoal>): LanguageGoal => ({ days: 0, today: 0, goal: 10, met: false, past: [], recent: true, ...extra });
const src = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');

describe("Finish today's goals (LYR-370)", () => {
  const words = [
    word('a', { history: answered(now - DAY, now) }),
    word('b', { history: answered(now - DAY) }),
    word('c', { language: 'French', history: answered(now) }),
    word('d', { language: 'it', history: [{ at: now }] }),
  ];

  it("reads each language's streak and today's words, leaving out hidden ones", () => {
    const goals = languageGoals(words, ['fr', 'it'], { french: 2 }, [], now);
    expect(goals.fr).toMatchObject({ days: 2, today: 2, goal: 2, met: true });
    expect(goals.it).toMatchObject({ days: 0, today: 0, goal: 10, met: false });
    expect(languageGoals(words, ['fr', 'it'], {}, ['french'], now).fr).toBeUndefined();
    expect(countsToday(words[1], now)).toBe(false);
    expect(countsToday(words[0], now)).toBe(true);
  });

  const goals = { it: goal({ days: 3, today: 2 }), de: goal({}), fr: goal({ days: 12, today: 4 }), pt: goal({ days: 5, today: 10, met: true }) };
  const due = { it: 152, de: 876, fr: 275, pt: 142 };
  const all = Object.keys(goals);

  it('with nothing ticked asks what is left in the languages with a streak running', () => {
    const round = goalRound(all, [], goals, due)!;
    expect(round).toEqual({ words: { it: 8, fr: 6 }, total: 14, reaches: true });
    expect(goalRoundText(round)).toEqual({ title: "Finish today's goals", detail: '8 Italian + 6 French' });
  });

  it('with languages ticked covers only those, a new streak too', () => {
    expect(goalRoundText(goalRound(all, ['fr'], goals, due)!, true)).toEqual({ title: 'Finish goal', detail: '6 more in French' });
    expect(goalRound(all, ['de'], goals, due)).toEqual({ words: { de: 10 }, total: 10, reaches: true });
    expect(goalRoundText(goalRound(all, ['it', 'de', 'fr'], goals, due)!).detail).toBe('24 words in 3 languages');
    expect(goalRound(all, ['pt'], goals, due)).toBeNull();
  });

  it("doesn't count due words already answered today, and says when too few are due to finish", () => {
    const few = { fr: goal({ days: 1, today: 4 }) };
    const round = goalRound(['fr'], [], few, { fr: 5 }, { fr: 2 })!;
    expect(round).toEqual({ words: { fr: 3 }, total: 3, reaches: false });
    expect(goalRoundText(round).title).toBe("Toward today's goal");
    expect(goalRound(['fr'], [], few, { fr: 2 }, { fr: 2 })).toBeNull();
  });

  it('takes away only the words answered today that are due for the ticked skills (LYR-404)', () => {
    // Meaning was answered two hours ago and isn't due again; its other skills are
    const earlier = now - 2 * 3600000;
    const passed = Object.fromEntries(['meaning', 'lyric', 'lyric-blind', 'meaning-ipa'].map((t) => [t, { correct: true, at: earlier }]));
    const today = ['maison', 'fleur'].map((id) => word(id, {
      pronunciation: 'a',
      masteryLevel: 'Seen',
      contexts: [{ songId: 's', lyricsLine: `la ${id} brille`, translationLine: 'the thing shines', definition: 'thing' }],
      quiz: { right: 4, wrong: 0, streak: 1, lastAnsweredAt: earlier, skillAt: { meaning: earlier } },
      quizTypes: passed,
      history: answered(earlier),
    }));
    expect(dueTypes(today[0], now, ['meaning'])).toEqual([]);
    expect(answeredDueCounts(today, ['fr'], ['meaning'], now)).toEqual({});
    expect(dueTypes(today[0], now)).not.toEqual([]);
    expect(answeredDueCounts(today, ['French'], undefined, now)).toEqual({ French: 2 });
    expect(src('components/ReviewSession.tsx')).toContain('goalRound(languages, picked, goals, counts, answeredDue)');
  });

  it('shows the streak on Review done only when that review met the goal', () => {
    const before = [word('a'), word('b', { history: answered(now) })];
    const after = [word('a', { history: answered(now) }), before[1]];
    expect(goalsMetBy(before, after, ['fr'], { french: 2 }, [], now)).toEqual([{ language: 'fr', days: 1, today: 2, goal: 2 }]);
    expect(goalsMetBy(before, after, ['fr'], { french: 1 }, [], now)).toEqual([]);
    expect(goalsMetBy(before, after, ['fr'], { french: 3 }, [], now)).toEqual([]);
  });
});

describe('Songs and books moved up (LYR-370)', () => {
  const inSong = { songId: 's', context: 'x' };
  const inBook = { bookId: 'b', bookTitle: 'Candide', context: 'y', bookAt: { chapter: 2, paragraph: 0, sentence: 0 } };
  const songs = [{ id: 's', songName: 'La Nuit claire', originalLyrics: 'lueur sur la mer', originalLanguages: ['fr'], translations: [] }] as any[];
  const before = [
    word('lueur', { masteryLevel: 'Recognized', contexts: [inSong, inSong, inBook] }),
    word('port', { masteryLevel: 'Seen', contexts: [inSong] }),
    word('mer', { masteryLevel: 'Known' }),
  ];
  const after = [{ ...before[0], masteryLevel: 'Recalled' }, before[1], before[2]];

  it('counts each source once per word, with its words at 50% before and after', () => {
    const gains = sourceGains(before, after, new Set(['lueur', 'port']), songs, songSavedWords(songs, after, {}));
    expect(gains).toEqual([
      { kind: 'song', id: 's', title: 'La Nuit claire', up: 1, levels: { Recalled: 1, Seen: 1, Known: 1 }, before: 1, after: 2, total: 3 },
      { kind: 'book', id: 'b', title: 'Candide', up: 1, levels: { Recalled: 1 }, before: 0, after: 1, total: 1 },
    ]);
    expect(gainDetail(gains[0])).toBe('words at 50%+, was 1');
    expect(gainDetail({ before: 2, after: 2 })).toBe('words at 50%+');
  });

  it('counts every word asked that changed level, up or down', () => {
    const later = [after[0], { ...before[1], masteryLevel: 'Known' }, { ...before[2], masteryLevel: 'Seen' }] as any[];
    expect(levelMoves(before, later, new Set(['lueur', 'port', 'mer']))).toEqual({ up: 2, down: 1 });
    expect(levelMoves(before, later, new Set(['lueur']))).toEqual({ up: 1, down: 0 });
  });

  it('is empty when nothing asked moved up, and lists a few at most', () => {
    expect(sourceGains(before, after, new Set(['port']), songs, songSavedWords(songs, after, {}))).toEqual([]);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, songName: `S${i}` }));
    const contexts = many.map((s) => ({ songId: s.id, context: 'x' }));
    const gains = sourceGains([word('w', { contexts })], [word('w', { contexts, masteryLevel: 'Known' })], new Set(['w']), many, () => ({ ids: new Set(['w']), listed: 0 }));
    expect(gains).toHaveLength(MAX_SOURCE_GAINS);
  });

  it('is kept with past reviews', () => {
    expect(src('screens/ReviewHistoryScreen.tsx')).toContain('gains={review.result?.gains}');
    expect(src('components/ReviewSession.tsx')).toContain('gains={gains}');
  });
});

describe('Warm-up before a song or chapter (LYR-370)', () => {
  it("finds a chapter's saved words", () => {
    const at = (chapter: number, bookId = 'b') => ({ contexts: [{ bookId, bookAt: { chapter, paragraph: 0, sentence: 0 } }] });
    expect(chapterWords([word('a', at(1)), word('b', at(2)), word('c', at(1, 'other'))], 'b', 1).map((w) => w.id)).toEqual(['a']);
  });

  it('is offered once a day for each song or chapter', () => {
    const first = offerWarmUp(null, 'song:a', now)!;
    expect(offerWarmUp(first, 'song:a', now)).toBeNull();
    const second = offerWarmUp(first, 'book:b:1', now)!;
    expect(second.ids).toEqual(['song:a', 'book:b:1']);
    expect(offerWarmUp(second, 'song:a', now + DAY)?.ids).toEqual(['song:a']);
    expect(readWarmUps(JSON.stringify(second))).toEqual(second);
    expect(readWarmUps('nope')).toBeNull();
  });

  it('goes back to the song or chapter in place of Review done', () => {
    expect(src('components/HostedReviewPane.tsx')).toContain('onDone={review.onDone}');
    expect(src('components/ReviewSession.tsx')).toContain('if (finished) onDone?.();');
    expect(cancelReviewLabel(true, true)).toBe('Skip the rest of the warm-up');
  });
});

import { QUIZ_TYPES, type ReviewItem } from './reviewQuiz';
import { wordMeaning, type ReviewLog, type ReviewLogItem, type ReviewLogLine } from './reviewLog';
import { reviewResultTarget, type ReviewResultTarget } from './reviewResult';
import { skillType } from './skills';

/** A quiz type's name on a card: the ones Review can't be asked to pick, e.g. line quizzes, go by their skill type's */
export const doneQuizLabel = (type?: string) => (type ? QUIZ_TYPES.find((t) => t.id === type)?.label ?? skillType(type)?.name ?? type : undefined);

/** One word's card on Review done, live or opened from Review history (LYR-122) */
export interface ReviewDoneCard {
  key: string;
  wordId: string;
  word: string;
  language: string;
  meaning?: string;
  correct: boolean;
  line?: string;
  wordAt?: { start: number; end: number };
  translation?: string;
  /** Where tapping the card opens the song, or null when it has no song line */
  target: ReviewResultTarget | null;
  /** The quiz type's id, its points and whether a hint was used, from the review's log */
  type?: string;
  points?: number;
  hinted?: boolean;
}

export type ReviewDoneFilter = 'all' | 'wrong' | 'right';

const meaningOf = (item: Pick<ReviewItem, 'entry'> & Partial<ReviewItem>) => item.target?.answer ?? wordMeaning(item.entry) ?? '';
const translationOf = (item: Pick<ReviewItem, 'entry'> & Partial<ReviewItem>) => {
  const translation = item.lineTyping?.translation ?? item.hint;
  return translation && translation !== meaningOf(item) ? translation : undefined;
};

/**
 * An asked word as Review done shows it: what its card needs besides the answer and the log's points. The review left
 * half way keeps these for its answered words, so Review done has them all after it's carried on (LYR-682)
 */
export interface AskedWord extends ReviewLogLine {
  id: string;
  word: string;
  language: string;
  meaning?: string;
  type?: string;
  /** The scored words of a typed line, each with where it sits in the line */
  graded?: { id: string; wordAt?: { start: number; end: number } }[];
}

export function askedWordOf(item: Pick<ReviewItem, 'entry'> & Partial<ReviewItem>): AskedWord {
  const { entry, lineTyping } = item;
  const line = item.line?.trim() ? item.line : undefined;
  const target = reviewResultTarget(item);
  const meaning = meaningOf(item);
  const translation = translationOf(item);
  return {
    id: entry.id,
    word: entry.word,
    language: entry.language,
    ...(meaning ? { meaning } : {}),
    ...(item.typeId ? { type: item.typeId } : {}),
    ...(line ? { line } : {}),
    ...(item.wordAt ? { wordAt: item.wordAt } : {}),
    ...(translation ? { translation } : {}),
    ...(target ? { songId: target.songId } : {}),
    ...(target?.occurrence !== undefined ? { occurrence: target.occurrence } : {}),
    ...(lineTyping?.graded?.length ? { graded: lineTyping.graded.map((g) => ({ id: g.entry.id, ...(g.spots[0] ? { wordAt: g.spots[0] } : {}) })) } : {}),
  };
}

/** Every word a round asked, the ones graded in a typed line too */
export const askedWordIds = (asked: (AskedWord | null)[]): Set<string> => new Set(asked.flatMap((w) => (w ? [w.id, ...(w.graded ?? []).map((g) => g.id)] : [])));

/**
 * The line each word of a round was asked from, by word id, to keep with its past review: the quiz's
 * own word, and every scored word of a typed line
 */
export function askedLines(asked: (AskedWord | null)[]): Map<string, ReviewLogLine> {
  const lines = new Map<string, ReviewLogLine>();
  for (const w of asked) {
    if (!w?.line) continue;
    const { line, translation, songId } = w;
    if (!lines.has(w.id)) lines.set(w.id, { line, wordAt: w.wordAt, translation, songId, occurrence: w.occurrence });
    for (const g of w.graded ?? []) {
      if (!lines.has(g.id)) lines.set(g.id, { line, wordAt: g.wordAt, translation, songId });
    }
  }
  return lines;
}

export const reviewDoneLines = (items: ReviewItem[]) => askedLines(items.map(askedWordOf));

/** The live Review done cards: one per first try, with its points and quiz type from the round's log */
export function askedCards(asked: (AskedWord | null)[], answers: boolean[], logItems: ReviewLogItem[] = []): ReviewDoneCard[] {
  const logged = new Map(logItems.map((i) => [i.wordId, i]));
  return asked.flatMap((w, n) => {
    if (!w) return [];
    const log = logged.get(w.id);
    return [{
      key: `${w.id}-${n}`,
      wordId: w.id,
      word: w.word,
      language: w.language,
      meaning: w.meaning,
      correct: !!answers[n],
      line: w.line,
      wordAt: w.wordAt,
      translation: w.translation,
      target: w.line && w.songId ? { songId: w.songId, word: w.word, line: w.line.trim(), occurrence: w.occurrence } : null,
      type: log?.type ?? w.type,
      points: log?.points,
      hinted: log?.hinted,
    }];
  });
}

export const liveDoneCards = (items: ReviewItem[], answers: boolean[], logItems?: ReviewLogItem[]) => askedCards(items.map(askedWordOf), answers, logItems);

/** A past review's cards: one per word asked, with the line it was asked from when that was kept */
export function pastDoneCards(review: ReviewLog): ReviewDoneCard[] {
  return review.items.map((i, n) => ({
    key: `${i.wordId}-${i.at}-${n}`,
    wordId: i.wordId,
    word: i.word,
    language: i.language,
    meaning: i.meaning,
    correct: i.correct,
    line: i.line,
    wordAt: i.wordAt,
    translation: i.translation,
    target: i.line && i.songId ? { songId: i.songId, word: i.word, line: i.line, occurrence: i.occurrence } : null,
    type: i.type,
    points: i.points,
    hinted: i.hinted,
  }));
}

export const filterDoneCards = (cards: ReviewDoneCard[], filter: ReviewDoneFilter) =>
  filter === 'all' ? cards : cards.filter((c) => c.correct === (filter === 'right'));

/** The points a review's answers moved its words by, or undefined when none were kept (rebuilt reviews) */
export function reviewPoints(items: Pick<ReviewLogItem, 'points'>[]): number | undefined {
  if (!items.some((i) => i.points !== undefined)) return undefined;
  return items.reduce((n, i) => n + (i.points ?? 0), 0);
}

/** "+131" or "−5", as the points stat shows it */
export const signedPoints = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0');

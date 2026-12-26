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

const meaningOf = (item: ReviewItem) => item.target?.answer ?? wordMeaning(item.entry) ?? '';
const translationOf = (item: ReviewItem) => {
  const translation = item.lineTyping?.translation ?? item.hint;
  return translation && translation !== meaningOf(item) ? translation : undefined;
};

/**
 * The line each word of a round was asked from, by word id, to keep with its past review: the quiz's
 * own word, and every scored word of a typed line
 */
export function reviewDoneLines(items: ReviewItem[]): Map<string, ReviewLogLine> {
  const lines = new Map<string, ReviewLogLine>();
  for (const item of items) {
    const line = item.line?.trim() ? item.line : undefined;
    if (!line) continue;
    const target = reviewResultTarget(item);
    const songId = target?.songId;
    const translation = translationOf(item);
    if (!lines.has(item.entry.id)) lines.set(item.entry.id, { line, wordAt: item.wordAt, translation, songId, occurrence: target?.occurrence });
    for (const g of item.lineTyping?.graded ?? []) {
      if (lines.has(g.entry.id)) continue;
      lines.set(g.entry.id, { line, wordAt: g.spots[0], translation, songId });
    }
  }
  return lines;
}

/** The live Review done cards: one per first try, with its points and quiz type from the round's log */
export function liveDoneCards(items: ReviewItem[], answers: boolean[], logItems: ReviewLogItem[] = []): ReviewDoneCard[] {
  const logged = new Map(logItems.map((i) => [i.wordId, i]));
  return items.map((item, n) => {
    const log = logged.get(item.entry.id);
    const meaning = meaningOf(item);
    return {
      key: `${item.entry.id}-${n}`,
      wordId: item.entry.id,
      word: item.entry.word,
      language: item.entry.language,
      meaning: meaning || undefined,
      correct: !!answers[n],
      line: item.line?.trim() ? item.line : undefined,
      wordAt: item.wordAt,
      translation: translationOf(item),
      target: reviewResultTarget(item),
      type: log?.type ?? item.typeId,
      points: log?.points,
      hinted: log?.hinted,
    };
  });
}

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

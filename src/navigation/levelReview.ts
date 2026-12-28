import { songModeOn } from '../services/spotify';
import { useStore } from '../store/useStore';
import type { TextSource, WordEntry } from '../types';
import { cefrProgress, cefrSkills } from '../utils/cefr';
import { nextLevel, type LevelTarget } from '../utils/levelReview';
import { reviewItems, type ReviewItem } from '../utils/reviewQuiz';
import { dueTypes } from '../utils/wordQuiz';
import { REVIEW_FILTERS, sourceReviewSetup } from '../utils/textSource';
import { startReview } from './reviewHost';

/** Quizzes made before the review shows; the rest are made as it goes on */
const FIRST_QUIZZES = 2;

/**
 * The quizzes that lead to a level's next step, made one at a time (LYR-591): the due words that can count toward it,
 * the nearest first, without the words `asked` already
 */
export function* levelQuizzes(target: LevelTarget, asked: ReadonlySet<string>, wordFilter?: (word: WordEntry) => boolean): Generator<ReviewItem> {
  const { words, songs, knownLists } = useStore.getState();
  const skills = target.skill === 'average' ? undefined : [target.skill];
  const level = target.skill === 'average' ? cefrSkills(words, target.language, knownLists).average : cefrProgress(words, target.language, target.skill, knownLists);
  const ids = nextLevel(level, words, Date.now(), wordFilter ? words.filter(wordFilter) : words)?.review?.wordIds ?? [];
  const byId = new Map(words.map((w) => [w.id, w]));
  const asking = ids.flatMap((id) => (asked.has(id) ? [] : byId.get(id) ?? []));
  // No whole-line quizzes: each of them asks several words at once, in every skill
  for (const item of reviewItems(asking, words, Math.random, new Map(), songs, undefined, { keepOrder: true, skills, lines: false })) {
    // Answered meanwhile, here or on another device: it's not due any more
    const word = useStore.getState().words.find((w) => w.id === item.entry.id);
    if (word && dueTypes(word, Date.now(), skills).length) yield item;
  }
}

/**
 * Starts a review that asks due words until a language's next tenth of a level is reached (LYR-591), in its skill. Back
 * to setup from it opens the usual setup, of the source it was started from. False when no quiz could be made.
 */
export async function startLevelReview({ language, skill, goal, goalWords }: LevelTarget, source: TextSource = 'all'): Promise<boolean> {
  await songModeOn();
  const until: LevelTarget = { language, skill, goal, goalWords };
  const wordFilter = REVIEW_FILTERS[source];
  const making = levelQuizzes(until, new Set(), wordFilter);
  const items: ReviewItem[] = [];
  for (let made = making.next(); !made.done && items.push(made.value) < FIRST_QUIZZES; made = making.next()) {
    // The button's spinner keeps turning between the quizzes
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (!items.length) return false;
  startReview({
    dueItems: items,
    startSize: items.length,
    source,
    wordFilter,
    skills: skill === 'average' ? undefined : [skill],
    until,
    setup: () => sourceReviewSetup(source, useStore.getState()),
  });
  return true;
}

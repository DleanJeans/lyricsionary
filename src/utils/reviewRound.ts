import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';

/** What an answer moves on a word, as it was when the review started: its level and its skills' points (LYR-682) */
export type WordAtStart = Pick<WordEntry, 'masteryLevel' | 'quizTypes' | 'skillCarry' | 'senses'>;
const MOVED = ['masteryLevel', 'quizTypes', 'skillCarry', 'senses'] as const satisfies readonly (keyof WordAtStart)[];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * The words of the review's languages that moved since it started, as they were then: kept with a review left half
 * way, so Review done's levels go from where the whole review started. `kept` are the ones from before it was carried on.
 */
export function movedWords(start: WordEntry[], now: WordEntry[], languages: Iterable<string>, kept: Record<string, WordAtStart> = {}): Record<string, WordAtStart> {
  const moved = { ...kept };
  if (start === now) return moved;
  const keys = new Set([...languages].map(languageKey));
  const was = new Map(start.map((w) => [w.id, w]));
  for (const w of now) {
    const old = was.get(w.id);
    if (!old || old === w || moved[w.id] || !keys.has(languageKey(w.language)) || MOVED.every((part) => same(old[part], w[part]))) continue;
    moved[w.id] = Object.fromEntries(MOVED.flatMap((part) => (old[part] === undefined ? [] : [[part, old[part]]])));
  }
  return moved;
}

/** The saved words as they were when the review started, from the ones now and those that moved since */
export function wordsAtStart(words: WordEntry[], moved: Record<string, WordAtStart>, startedAt: number): WordEntry[] {
  return words.flatMap((w) => {
    if ((w.savedAt ?? 0) >= startedAt) return [];
    const was = moved[w.id];
    const answered = !!w.history?.some((e) => e.at >= startedAt);
    if (!was && !answered) return [w];
    return [{
      ...w,
      ...(was ? Object.fromEntries(MOVED.map((part) => [part, was[part]])) : {}),
      // Today's answers from before it count toward the streak goal, its own don't yet
      ...(answered ? { history: w.history!.filter((e) => e.at < startedAt) } : {}),
    }];
  });
}

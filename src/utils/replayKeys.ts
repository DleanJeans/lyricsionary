/** Web: the keys that play a listening quiz again (LYR-648) */

export type ReplayPlace = 'main' | 'side';

/** Space replays at any time, except in a text box, where it types a space */
export function spaceReplays(e: { key: string; typing: boolean; modified: boolean }): boolean {
  return e.key === ' ' && !e.typing && !e.modified;
}

/** Enter replays while nothing is answered or selected, and isn't taken from a text box or a focused button */
export function enterReplays(e: { key: string; typing: boolean; modified: boolean; onButton: boolean; unanswered: boolean; repeat: boolean; used: boolean }): boolean {
  return e.key === 'Enter' && e.unanswered && !e.typing && !e.modified && !e.onButton && !e.repeat && !e.used;
}

/** Which of the listening quizzes on screen a key is for: the screen's own over the sidebar's Quick quiz, then the newest */
export function replayTarget<T extends { place: ReplayPlace }>(shown: T[]): T | undefined {
  return [...shown].reverse().find((t) => t.place === 'main') ?? shown[shown.length - 1];
}

import type { LearnLine } from '../components/LearnLyricsView';

const sameText = (a: LearnLine, b: LearnLine) => a.original === b.original && a.romanized === b.romanized && JSON.stringify(a.translations) === JSON.stringify(b.translations);

/** The lines worked out again, with the ones that read the same as before kept as they were, and the same list when all do */
export function keepSameLines(before: LearnLine[], after: LearnLine[]): LearnLine[] {
  const kept = after.map((line, i) => (before[i] && sameText(before[i], line) ? before[i] : line));
  return before.length === kept.length && kept.every((line, i) => line === before[i]) ? before : kept;
}

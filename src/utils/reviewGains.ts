import { MASTERY_LEVELS, type Book, type MasteryLevel, type Song, type WordEntry } from '../types';

type LevelCounts = Partial<Record<MasteryLevel, number>>;

/** A song or book with words a review moved up a level (LYR-370), kept with the review's log */
export interface SourceGain {
  kind: 'song' | 'book';
  id: string;
  title: string;
  /** Its words that moved up a level in the review */
  up: number;
  /** Its saved words by level, after the review */
  levels: LevelCounts;
  /** Its words at 50% or more, before and after */
  before: number;
  after: number;
  total: number;
}

/** How many songs and books Review done lists */
export const MAX_SOURCE_GAINS = 5;

const levelOf = (w: Pick<WordEntry, 'masteryLevel'>): MasteryLevel => w.masteryLevel ?? 'Seen';
const atHalf = (level: MasteryLevel) => level === 'Recalled' || level === 'Known';

/** How many of the words asked moved up and down a level in the review */
export function levelMoves(before: WordEntry[], after: WordEntry[], asked: ReadonlySet<string>): { up: number; down: number } {
  const was = new Map(before.filter((w) => asked.has(w.id)).map((w) => [w.id, MASTERY_LEVELS.indexOf(levelOf(w))]));
  let up = 0;
  let down = 0;
  for (const w of after) {
    const old = was.get(w.id);
    if (old === undefined) continue;
    const now = MASTERY_LEVELS.indexOf(levelOf(w));
    if (now > old) up++;
    else if (now < old) down++;
  }
  return { up, down };
}

/**
 * The songs and books the reviewed words that moved up a level were saved from, the ones with the most first.
 * `songWords` finds a song's saved words and how many of its words are on the known list, as its card in Songs counts them.
 */
export function sourceGains(
  before: WordEntry[],
  after: WordEntry[],
  asked: ReadonlySet<string>,
  songs: Pick<Song, 'id' | 'songName'>[],
  songWords: (songId: string) => { ids: ReadonlySet<string>; listed: number },
  /** The listed books, for a renamed one's title (LYR-552) */
  books: Pick<Book, 'id' | 'title'>[] = []
): SourceGain[] {
  const was = new Map<string, WordEntry>();
  for (const w of before) if (asked.has(w.id)) was.set(w.id, w);
  const moved = after.filter((w) => {
    const old = was.get(w.id);
    return !!old && MASTERY_LEVELS.indexOf(levelOf(w)) > MASTERY_LEVELS.indexOf(levelOf(old));
  });
  if (!moved.length) return [];
  const songById = new Map(songs.map((s) => [s.id, s]));
  const found = new Map<string, { kind: 'song' | 'book'; id: string; title: string; up: number }>();
  for (const w of moved) {
    const seen = new Set<string>();
    for (const c of w.contexts ?? []) {
      const kind = c.bookId ? 'book' : 'song';
      const id = c.bookId ?? c.songId;
      const title = c.bookId ? books.find((b) => b.id === c.bookId)?.title ?? c.bookTitle : id && songById.get(id)?.songName;
      if (!id || !title || seen.has(`${kind}:${id}`)) continue;
      seen.add(`${kind}:${id}`);
      const source = found.get(`${kind}:${id}`) ?? { kind, id, title, up: 0 };
      source.up++;
      found.set(`${kind}:${id}`, source);
    }
  }
  const top = [...found.values()].sort((a, b) => b.up - a.up).slice(0, MAX_SOURCE_GAINS);
  return top.map((source) => {
    const { ids, listed } =
      source.kind === 'song' ? songWords(source.id) : { ids: new Set(after.filter((w) => w.contexts?.some((c) => c.bookId === source.id)).map((w) => w.id)), listed: 0 };
    const levels: LevelCounts = listed ? { Known: listed } : {};
    let beforeCount = listed;
    let afterCount = listed;
    let total = listed;
    for (const w of after) {
      if (!ids.has(w.id)) continue;
      const level = levelOf(w);
      levels[level] = (levels[level] ?? 0) + 1;
      total++;
      if (atHalf(level)) afterCount++;
      if (atHalf(levelOf(was.get(w.id) ?? w))) beforeCount++;
    }
    return { ...source, levels, before: beforeCount, after: afterCount, total };
  });
}

/** What follows "27 of 32": "words at 50%+, was 24", or without the last part when the count stayed */
export const gainDetail = (gain: Pick<SourceGain, 'before' | 'after'>) =>
  gain.before === gain.after ? 'words at 50%+' : `words at 50%+, was ${gain.before}`;

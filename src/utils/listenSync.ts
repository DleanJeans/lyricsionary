import { editDistance } from './editDistance';

/**
 * Timing a song's lines from what speech recognition catches while the song plays (LYR-663). The words
 * are already known, so this only has to find when each line is sung: the caught words are lined up
 * with the lyrics in order, and the lines nothing was caught of are estimated from their neighbours.
 */

/** A word the recognizer caught, and where the song was then */
export interface HeardWord {
  word: string;
  timeMs: number;
}

export interface ListenedLine {
  /** Null for a line that isn't sung (blank, or a header like [Chorus]) */
  timeMs: number | null;
  /** Timed by its own words rather than estimated */
  heard: boolean;
}

/** From a word being sung to the recognizer reporting it */
export const HEARING_DELAY_MS = 900;
const WORD_MS = 350;
/** Per word of a line, where no two heard lines tell how fast the song goes */
const DEFAULT_WEIGHT_MS = 600;

/** Scripts written without spaces are lined up by character */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

export function listenWords(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/(?<=\p{Script=Latin})\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .flatMap((word) => (UNSPACED.test(word) ? [...word] : [word]))
    .filter(Boolean);
}

const isSung = (line: string) => !/^\s*(\[[^\]]*\]|\([^)]*:\))\s*$/.test(line) && listenWords(line).length > 0;

/** What matching two words is worth, 0 for different words: long words say more than "the" */
function wordScore(lyric: string, heard: string): number {
  const weight = Math.min(lyric.length, 8);
  if (lyric === heard) return weight;
  const slack = lyric.length >= 8 ? 2 : lyric.length >= 4 ? 1 : 0;
  if (!slack || Math.abs(lyric.length - heard.length) > slack) return 0;
  return editDistance(lyric, heard) <= slack ? weight * 0.6 : 0;
}

interface LyricWord {
  word: string;
  line: number;
  at: number;
}

interface Match extends LyricWord {
  timeMs: number;
}

/** The best in-order pairing of lyric words with heard words */
function align(lyrics: LyricWord[], heard: HeardWord[]): Match[] {
  const n = lyrics.length;
  const m = heard.length;
  const score = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const worth = lyrics.map((l) => Float64Array.from(heard, (h) => wordScore(l.word, h.word)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const w = worth[i - 1][j - 1];
      score[i][j] = Math.max(score[i - 1][j], score[i][j - 1], w ? score[i - 1][j - 1] + w : 0);
    }
  }
  const matches: Match[] = [];
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const w = worth[i - 1][j - 1];
    if (w && score[i][j] === score[i - 1][j - 1] + w) {
      matches.push({ ...lyrics[i - 1], timeMs: heard[j - 1].timeMs });
      i--;
      j--;
    } else if (score[i][j] === score[i - 1][j]) i--;
    else j--;
  }
  return matches.reverse();
}

/** When the line started, if enough of it was caught close together to trust */
function lineStart(matches: Match[], words: string[]): number | null {
  // The biggest group heard within a few seconds of its first word
  let group: Match[] = [];
  for (let i = 0; i < matches.length; i++) {
    const near = matches.slice(i).filter((m) => m.timeMs - matches[i].timeMs <= 8000);
    if (near.length > group.length) group = near;
  }
  if (!group.length) return null;
  const enough = group.length >= 2 || words.length === 1 || group[0].word.length >= 6;
  if (!enough) return null;
  return Math.max(0, group[0].timeMs - group[0].at * WORD_MS);
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Every line's start from the words heard (times already as sung: see HEARING_DELAY_MS). Null when
 * nothing heard fits the lyrics, so there's nothing to estimate from.
 */
export function timeLines(lines: string[], heard: HeardWord[], durationMs?: number): ListenedLine[] | null {
  const words = lines.map((line) => (isSung(line) ? listenWords(line) : []));
  const lyrics = words.flatMap((list, line) => list.map((word, at) => ({ word, line, at })));
  const matches = align(lyrics, heard);

  const anchors: { line: number; timeMs: number }[] = [];
  words.forEach((list, line) => {
    const timeMs = lineStart(matches.filter((m) => m.line === line), list);
    if (timeMs === null) return;
    // Lines start in order
    if (anchors.length && timeMs <= anchors[anchors.length - 1].timeMs) return;
    anchors.push({ line, timeMs });
  });
  if (!anchors.length) return null;

  const sung = words.flatMap((list, line) => (list.length ? [line] : []));
  // How far into the singing each sung line starts, counted in words (plus the breath between lines)
  const into = new Map<number, number>();
  let total = 0;
  for (const line of sung) {
    into.set(line, total);
    total += words[line].length + 1;
  }
  const rates = anchors.slice(1).map((b, i) => (b.timeMs - anchors[i].timeMs) / (into.get(b.line)! - into.get(anchors[i].line)!));
  const rate = rates.length ? median(rates) : DEFAULT_WEIGHT_MS;

  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  const end = durationMs ?? Infinity;
  const times = new Map(anchors.map((a) => [a.line, a.timeMs]));
  for (const line of sung) {
    if (times.has(line)) continue;
    const at = into.get(line)!;
    if (line < first.line) times.set(line, Math.max(0, first.timeMs - (into.get(first.line)! - at) * rate));
    else if (line > last.line) times.set(line, Math.min(end, last.timeMs + (at - into.get(last.line)!) * rate));
    else {
      const next = anchors.findIndex((a) => a.line > line);
      const a = anchors[next - 1];
      const b = anchors[next];
      const share = (at - into.get(a.line)!) / (into.get(b.line)! - into.get(a.line)!);
      times.set(line, a.timeMs + share * (b.timeMs - a.timeMs));
    }
  }

  const heardLines = new Set(anchors.map((a) => a.line));
  return lines.map((_, line) => {
    const timeMs = times.get(line);
    return { timeMs: timeMs === undefined ? null : Math.round(timeMs), heard: heardLines.has(line) };
  });
}

/**
 * Collects the words of the recognizer's results. A stretch of singing is reported again and again as it
 * grows, so each word keeps the time it first showed up at.
 */
export function createWordCollector() {
  const done: HeardWord[] = [];
  let open: HeardWord[] = [];
  return {
    add(transcript: string, isFinal: boolean, songMs: number) {
      const timeMs = Math.max(0, songMs - HEARING_DELAY_MS);
      const next = listenWords(transcript).map((word, i) => ({ word, timeMs: open[i]?.timeMs ?? timeMs }));
      if (isFinal) {
        done.push(...next);
        open = [];
      } else open = next;
    },
    /** The session ended without a final result: what it had so far counts */
    close() {
      done.push(...open);
      open = [];
    },
    words: (): HeardWord[] => [...done, ...open],
  };
}

const stamp = (ms: number) => {
  const total = Math.round(ms / 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 6000))}:${pad(Math.floor(total / 100) % 60)}.${pad(total % 100)}`;
};

/** Marks synced lyrics made here apart from LRCLIB's, which they can be checked against */
export const LISTENED_TAG = '[by:listening]';

/** The timings as synced lyrics, so Learn follows them like LRCLIB's */
export function toLrc(lines: string[], timed: ListenedLine[]): string {
  return lines
    .flatMap((line, i) => {
      const time = timed[i]?.timeMs;
      return time === null || time === undefined ? [] : [`[${stamp(time)}] ${line.trim()}`];
    })
    .join('\n');
}

export interface Accuracy {
  /** How many lines both have a time */
  lines: number;
  /** The typical line is off by this much */
  medianMs: number;
  /** Positive: the listened times run late */
  leanMs: number;
  /** Share of lines within 3 seconds, 0 to 1 */
  close: number;
}

/** How the listened times compare with the song's real synced lyrics */
export function compareTimings(listened: (number | null)[], real: (number | null)[]): Accuracy | null {
  const offs = listened.flatMap((time, i) => {
    const other = real[i];
    return time === null || other === null || other === undefined ? [] : [time - other];
  });
  if (!offs.length) return null;
  return {
    lines: offs.length,
    medianMs: median(offs.map(Math.abs)),
    leanMs: median(offs),
    close: offs.filter((off) => Math.abs(off) <= 3000).length / offs.length,
  };
}

export const formatSongTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

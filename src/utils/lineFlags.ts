/**
 * Where a multilingual song's line shows language flags: one in front of the line for its main language, and,
 * where a run of words is in another of the song's languages, a small raised flag on each side of the run,
 * e.g. 🇫🇷 ᴵᵀPer teᴵᵀ je refuserai le paradis
 */
export interface LineFlagRuns {
  /** Token index → the language of the run that starts there */
  starts: Map<number, string>;
  /** Token index → the language of the run that ends there */
  ends: Map<number, string>;
}

/**
 * `tokenLanguages` is the language of each token of the line (undefined for spaces and tokens nothing tells),
 * `main` the line's own language. Runs of the same other language are joined across spaces.
 */
export function lineFlagRuns(tokenLanguages: (string | undefined)[], main: string | undefined): LineFlagRuns {
  const starts = new Map<number, string>();
  const ends = new Map<number, string>();
  if (!main) return { starts, ends };
  let runStart = -1;
  let runEnd = -1;
  let runLanguage: string | undefined;
  const close = () => {
    if (runStart >= 0 && runLanguage) {
      starts.set(runStart, runLanguage);
      ends.set(runEnd, runLanguage);
    }
    runStart = -1;
    runEnd = -1;
    runLanguage = undefined;
  };
  tokenLanguages.forEach((language, i) => {
    if (!language) return; // a space keeps the run going
    if (language === main) return close();
    if (runLanguage && language !== runLanguage) close();
    if (runStart < 0) runStart = i;
    runLanguage = language;
    runEnd = i;
  });
  close();
  return { starts, ends };
}

/** Whether a song is in more than one language, so its lines show flags */
export const isMultilingualSong = (song?: { originalLanguages?: string[] } | null): boolean =>
  (song?.originalLanguages?.length ?? 0) > 1;

/**
 * Size and lift of a run's raised flag. The flag sits at the bottom of the row like the words, lifted to the top of
 * the word's text line, so meaning/IPA above the words never drags it up with them (LYR-103).
 */
export function runFlagBox(fontSize: number): { fontSize: number; lineHeight: number; marginBottom: number } {
  const flag = fontSize * 0.5;
  const lineHeight = flag * 1.6;
  return { fontSize: flag, lineHeight, marginBottom: fontSize * 1.6 - lineHeight };
}

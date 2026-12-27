import { MARKERS } from './lineLanguage';

// A song's language from its common words, for songs saved without one (e.g. lyrics from a Google panel or a
// Genius page that didn't say), so their words count in that language instead of "unknown"
const markerSets = Object.entries(MARKERS).map(([name, words]) => [name[0].toUpperCase() + name.slice(1), new Set(words.split(' '))] as const);

// At least this share of the words are common words of the language, and it has this many times the votes of
// the next language, so a few French words in an English song or another language's lyrics guess nothing
const MIN_SHARE = 0.15;
const MIN_LEAD = 3;
const MIN_WORDS = 20;

/** The language a song's lyrics are most likely in, e.g. "French", or undefined when it isn't clear */
export function guessSongLanguage(lyrics: string | undefined, { minWords = MIN_WORDS, minShare = MIN_SHARE, minLead = MIN_LEAD } = {}): string | undefined {
  const words = (lyrics ?? '').toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{M}']+/gu) ?? [];
  if (words.length < minWords) return undefined;
  const votes = new Map<string, number>();
  for (const word of words) {
    const matches = markerSets.filter(([, set]) => set.has(word));
    for (const [name] of matches) votes.set(name, (votes.get(name) ?? 0) + 1 / matches.length);
  }
  const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] / words.length < minShare) return undefined;
  if (second && first[1] < second[1] * minLead) return undefined;
  return first[0];
}

/** The song's languages, or its guessed language when it was saved with none */
export function languagesOrGuess(languages: string[] | undefined, lyrics: string | undefined): string[] | undefined {
  if (languages?.length) return languages;
  const guess = guessSongLanguage(lyrics);
  return guess ? [guess] : languages;
}

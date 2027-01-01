import type { Song } from '../types';
import { cachedText } from './cachedText';

/**
 * Whether a saved meaning shows up in a line's English translation, e.g. kiffes "smoke hashish" isn't
 * in "The girl you're into keeps ghosting you": there it means something else, so a quiz on that line
 * asking for "smoke hashish" would be wrong. Meanings are English (Wiktionary), so only an English
 * translation can be checked.
 *
 * Each of the meaning's words (not to/the/someone...) is compared by its stem with the translation's,
 * so "smoke" finds "smoking", "cry" finds "cries", and common irregular forms ("went" for "go") count.
 * Any one of them showing up is enough, so a meaning is only called missing when none of it is there.
 */

// Words that say nothing of the meaning itself, or are grammar notes
const FILLER = new Set(
  (
    'a an the to be is are am was were been being of in on at for with by from up out off and or not no as it its ' +
    's t re ve ll d m one oneself someone somebody something sth sb smb smth etc eg ie used expressing indicating ' +
    'informal slang colloquial vulgar figurative figuratively literally archaic dated rare especially esp usually ' +
    'also very kind sort type that which who this there do does did have has had get got make made thing way form ' +
    'plural singular verb noun adjective adverb participle tense feminine masculine neuter imperative subjunctive indicative'
  ).split(' '),
);

// Common English forms that don't share a stem with their base word
const IRREGULAR: Record<string, string> = {};
for (const group of [
  'go went gone goes going',
  'see saw seen',
  'take took taken',
  'give gave given',
  'come came',
  'say said',
  'know knew known',
  'think thought',
  'find found',
  'feel felt',
  'leave left',
  'tell told',
  'hold held',
  'keep kept',
  'bring brought',
  'buy bought',
  'fall fell fallen',
  'run ran',
  'sing sang sung',
  'drink drank drunk',
  'fly flew flown',
  'lose lost',
  'fight fought',
  'catch caught',
  'teach taught',
  'sleep slept',
  'break broke broken',
  'speak spoke spoken',
  'wake woke woken',
  'write wrote written',
  'eat ate eaten',
  'begin began begun',
  'swim swam swum',
  'win won',
  'sit sat',
  'stand stood',
  'understand understood',
  'hear heard',
  'meet met',
  'pay paid',
  'sell sold',
  'send sent',
  'spend spent',
  'build built',
  'forget forgot forgotten',
  'hide hid hidden',
  'ride rode ridden',
  'rise rose risen',
  'shake shook shaken',
  'steal stole stolen',
  'wear wore worn',
  'choose chose chosen',
  'blow blew blown',
  'grow grew grown',
  'throw threw thrown',
  'draw drew drawn',
  'bite bit bitten',
  'mean meant',
  'lead led',
  'feed fed',
  'bleed bled',
  'shoot shot',
  'light lit',
  'dream dreamt',
  'burn burnt',
  'freeze froze frozen',
  'drive drove driven',
  'forgive forgave forgiven',
  'lie lay lain lying',
  'die dying',
  'man men',
  'woman women',
  'child children',
  'foot feet',
  'tooth teeth',
  'mouse mice',
  'good better best',
  'bad worse worst',
  'i me my mine',
  'we us our',
  'he him his',
  'she her',
  'they them their',
  'you your yours',
]) {
  const [base, ...forms] = group.split(' ');
  for (const form of [
    base,
    ...forms,
  ])
    IRREGULAR[form] = base;
}

const stem = cachedText((word: string): string => {
  const w = IRREGULAR[word] ?? word;
  return w
    .replace(/ies$|ied$|ier$|iest$/, 'y')
    .replace(/(ing|ed|es|s|er|est|ly)$/, '')
    .replace(/(.)\1$/, '$1') // running -> runn -> run
    .replace(/[ey]$/, '');
});

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

const sameStem = (a: string, b: string) => {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  return a.startsWith(b) || b.startsWith(a);
};

/**
 * A meaning of only small words, e.g. "the" or "that, which": nearly every translation has one, so finding
 * it there says nothing about what the word means in the line (denen saved as "which" isn't "the" because
 * "Resulting in both of us being the losers" has a "the", LYR-676)
 */
export function onlySmallWords(definition: string): boolean {
  const words = wordsOf(definition.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '));
  return words.length > 0 && words.every((w) => FILLER.has(w));
}

/**
 * The meanings to mark in a line's translation: the ones saved or shown for the line, then the word's other
 * definitions. With one of the former, the latter's small-word ones are left out, so a "which" that isn't
 * in the translation doesn't mark its "the" (LYR-676)
 */
export function meaningsToMark(line: (string | null | undefined)[], others: string[]): string[] {
  const own = line.filter((d): d is string => !!d?.trim());
  return [...own, ...others.filter((d) => d.trim() && !(own.length && onlySmallWords(d)))];
}

/**
 * false when the meaning is surely not in the translation (none of its words is); true when it is, or
 * when it can't be told (no translation, or a meaning of filler words only)
 */
export function meaningInTranslation(definition: string | undefined, translation: string | undefined | null): boolean {
  if (!definition?.trim() || !translation?.trim()) return true;
  const meaningWords = wordsOf(definition.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).filter((w) => !FILLER.has(w));
  const meaningStems = [
    ...new Set(meaningWords.map(stem)),
  ].filter((s) => s.length >= 2);
  if (!meaningStems.length) return true;
  const translationStems = wordsOf(translation).map(stem);
  return meaningStems.some((m) => translationStems.some((t) => sameStem(m, t)));
}

/** Whether a song has an English translation, the only kind a meaning can be checked against */
export const hasEnglishTranslation = (song: Partial<Pick<Song, 'translations'>> | undefined): boolean =>
  !!song?.translations?.some((t) => t.language === 'English' && t.lyrics.trim());

/**
 * How well a saved meaning matches a line's English translation, higher is better: 3 when one of its
 * real words is there ("around" in "I look around"), 2 when a meaning of only small words ("at", "to")
 * is there word for word, 1 when it can't be told (no translation, or such a meaning that isn't
 * there word for word), 0 when it surely isn't there.
 */
export function meaningMatchScore(definition: string | undefined, translation: string | undefined | null): number {
  if (!definition?.trim() || !translation?.trim()) return 1;
  const meaningWords = wordsOf(definition.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '));
  const meaningStems = [...new Set(meaningWords.filter((w) => !FILLER.has(w)).map(stem))].filter((s) => s.length >= 2);
  const translationWords = wordsOf(translation);
  if (meaningStems.length) {
    const translationStems = translationWords.map(stem);
    return meaningStems.some((m) => translationStems.some((t) => sameStem(m, t))) ? 3 : 0;
  }
  // Only small words, e.g. "at" or "to": there word for word, or can't be told
  const small = meaningWords.filter((w) => w !== 'to' || meaningWords.length === 1);
  return small.length && small.every((w) => translationWords.includes(w)) ? 2 : 1;
}

/**
 * Of a word's saved meanings, the one its use in a line with this English translation has: um saved
 * as "at", "away", "to" and "around" means "around" in "I look around for a moment". The best match
 * (meaningMatchScore), the first saved among equal ones; undefined when none can be there.
 */
export function bestMeaningFor<T extends { definition?: string }>(contexts: T[], translation: string | undefined | null): T | undefined {
  let best: T | undefined;
  let bestScore = 0;
  for (const c of contexts) {
    if (!c.definition?.trim()) continue;
    const score = meaningMatchScore(c.definition, translation);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The context whose meaning a line with this English translation asks for: the one saved for the
 * line, unless the translation doesn't show it and does show another saved meaning's real word (um saved from "Ich schau mich
 * einmal um" as "at", when "around" is saved too and the line means "I look around"), as Learn shows
 * above the word. A small word like "the" never replaces it (onlySmallWords). With no saved one, the best
 * fitting one, if it surely fits.
 */
export function contextForTranslation<T extends { definition?: string }>(
  contexts: T[],
  saved: T | undefined,
  translation: string | undefined | null,
): T | undefined {
  if (!translation?.trim()) return saved;
  const best = bestMeaningFor(contexts, translation);
  const bestScore = best ? meaningMatchScore(best.definition, translation) : 0;
  if (!best || bestScore < 2) return saved;
  if (!saved?.definition?.trim()) return best;
  // The line's own saved meaning stays whenever the translation shows it: so saved as "that" in "...
  // you just buy Coco like that" isn't asked as "just", saved for another line (LYR-128)
  const savedScore = meaningMatchScore(saved.definition, translation);
  return savedScore < 2 && bestScore > savedScore && !onlySmallWords(best.definition!) ? best : saved;
}

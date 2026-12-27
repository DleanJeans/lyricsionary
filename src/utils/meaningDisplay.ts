import type { WordEntry, WordContext } from '../types';
import { savedTypeOf, shownDefinition } from './partOfSpeech';
import { findSavedWord } from './wordForms';
import { pickDefinition } from './definitionHighlight';
import type { WiktionaryDefinition } from './wiktionary';
import { hasSenses, meaningKeys, sensePoints, skillPoints, type SkillWord } from './skills';
import { meaningKey } from './wordMeanings';
import { isGivenNameDefinition, nameMeaning } from './givenName';
import { peekSynonyms } from './meaningSynonyms';
import { synonymsVersion } from './synonymPages';

/** A meaning to show above a word in full, up to its first ; or , or ( e.g. "to be able to; can" -> "to be able to" */
export function shortMeaning(text: string): string {
  return text.split(/[;,(]/)[0].trim() || text.trim();
}

/** The meaning picked (or the one that fits the line's translation, when given) for the word in this line, else the first one saved */
export function meaningAbove(entry: WordEntry, ctx?: Pick<WordContext, 'definition' | 'partOfSpeech' | 'hideAbove'> | null, fitting?: string | null): string {
  if (ctx?.hideAbove) return '';
  const text = fitting
    || ctx?.definition
    || entry.contexts.find((c) => c.definition)?.definition
    || entry.definitions?.[0]?.text
    || '';
  // Saved before a given name's meaning was the name: the description is too long to show
  if (isGivenNameDefinition(text)) return nameMeaning(entry.word);
  // Saved verbs keep their "to"; it's hidden here like in Look Up. The type is the shown meaning's own, which isn't
  // always this line's
  const partOfSpeech = text === ctx?.definition ? ctx.partOfSpeech : savedTypeOf(text, entry.contexts);
  return text ? shortMeaning(shownDefinition(text, partOfSpeech)) : '';
}

/**
 * The saved word that's spelled like this one, apart from case. In German a lowercase word is never the saved
 * noun (muss isn't Muss, LYR-395), and the spelling saved as written wins
 */
export function savedSpelled(word: string, language: string, words: WordEntry[]): WordEntry | undefined {
  const given = word.trim();
  const lower = given.toLowerCase();
  if (!lower) return undefined;
  const alike = words.filter((w) => w.word.toLowerCase() === lower);
  // A capitalized word, e.g. first in a line, can still be the one saved in lowercase
  return findSavedWord(alike, given, language) ?? findSavedWord(alike, lower, language);
}

/** The meaning of a wrong word that was picked or typed, when it's a saved word in the quiz's language (savedSpelled), else '' */
export function givenWordMeaning(given: string, language: string, words: WordEntry[]): string {
  const saved = savedSpelled(given, language, words);
  return saved ? meaningAbove(saved) : '';
}

/** The share of a split phrase's meaning shown above one of its words: with as many meaning words as phrase words each gets one ("feel like" -> feel, like), else the first word shows it all */
export function splitPhraseMeaning(meaning: string, part: number, partCount: number): string {
  const words = meaning.split(/\s+/).filter(Boolean);
  if (partCount > 1 && words.length === partCount) return words[part] ?? '';
  return part === 0 ? meaning : '';
}

// Picked meanings by word and translation, so drawing a line again doesn't search its translation again
const unsavedPicks = new Map<string, string>();

/**
 * The meaning above a word not saved yet, from the meanings Wiktionary gave when its IPA was read: the one
 * found in the line's translation (or the only one), e.g. ancora -> "still" in "That you're still on my mind".
 * '' when none of them is in it, so a guess never shows
 */
export function unsavedMeaningAbove(definitions: WiktionaryDefinition[] | undefined, translation: string | undefined, language?: string): string {
  if (!definitions?.length || !translation) return '';
  const key = `${synonymsVersion()}\u0000${language ?? ''}\u0000${translation}\u0000${definitions.map((d) => d.text).join('\u0001')}`;
  const cached = unsavedPicks.get(key);
  if (cached !== undefined) return cached;
  // Only kept synonyms (LYR-561): a whole page of new words asks Wiktionary nothing
  const synonyms = peekSynonyms(definitions, language);
  const picked = pickDefinition(definitions, translation, synonyms);
  const partOfSpeech = picked ? [...definitions, ...synonyms].find((d) => d.text === picked)?.partOfSpeech : undefined;
  const shown = picked ? shortMeaning(shownDefinition(picked, partOfSpeech)) : '';
  if (unsavedPicks.size > 5000) unsavedPicks.clear();
  unsavedPicks.set(key, shown);
  return shown;
}

/** The saved context that best fits a word on a line: this song's line and occurrence, then looser matches. Every pick keeps hideAbove */
export function pickWordContext(contexts: WordContext[] | undefined, songId: string | undefined, line: string, occurrence?: number) {
  if (!contexts || contexts.length === 0) return null;
  const occ = occurrence || 1;
  const exact = contexts.find((c) => c.songId === songId && c.context === line && (c.occurrence || 1) === occ);
  const found = exact
    || contexts.find((c) => c.songId === songId && c.context === line && !c.occurrence)
    || contexts.find((c) => c.songId === songId)
    || contexts.find((c) => c.context === line)
    || contexts[0];
  const full = !!exact || (found.songId === songId && found.context === line);
  return {
    emoji: found.emoji,
    ipa: found.ipa,
    definition: found.definition,
    partOfSpeech: found.partOfSpeech,
    definitionAt: full ? found.definitionAt : undefined,
    highlight: full ? found.highlight : undefined,
    hideAbove: found.hideAbove,
  };
}

/** Whether a known-list word (not saved) stays quiet: no IPA or meaning above it, only when known words go quiet and it isn't the active one */
export function knownListQuiet(listed: boolean, quietKnownWords: boolean, isActive: boolean): boolean {
  return listed && quietKnownWords && !isActive;
}

/** The meaning quiz under a tapped word stays off while meanings show above the words (they'd give the answer away) */
export function meaningQuizHidden(showMeaning: boolean, translationSeen: boolean, lookedUp: boolean): boolean {
  return showMeaning || translationSeen || lookedUp;
}

/**
 * Whether a saved word's meaning above it stays quiet: quiet is on and the Meaning of the meaning shown
 * (this line's context) is 100% (LYR-245). A word with several meanings goes by that meaning's own bar,
 * not the others'. Its IPA and emoji stay unless it is Known
 */
export function meaningQuiet(word: SkillWord | null | undefined, quiet: boolean, shown?: string | null): boolean {
  if (!word || !quiet) return false;
  if (!hasSenses(word)) return (skillPoints(word, 'meaning') ?? 0) >= 100;
  const key = meaningKey(shown ?? undefined);
  return !!key && meaningKeys(word).includes(key) && sensePoints(word, key) >= 100;
}

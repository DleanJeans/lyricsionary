import { MASTERY_LEVELS, type WordContext, type WordEntry } from '../types';
import { editDistance } from './editDistance';
import type { QuizStats } from './wordQuiz';
import { mergeWordHistories } from './wordHistory';
import { findWordSpots } from './wordLines';
import { isSameLanguage } from '../constants/languages';
import { isGermanLanguage } from '../languages/german';
import { phraseTogether } from './splitGap';

/** How a saved word is written: as saved, then the forms merged into it, e.g. vouloir, veux, voulez */
export const spellingsOf = (entry: WordEntry): string[] => [entry.word, ...(entry.forms ?? [])];

/** Whether a word is the saved word or one of its merged forms, ignoring case */
export const hasSpelling = (entry: WordEntry, word: string | undefined): boolean => {
  if (!word) return false;
  const lower = word.toLowerCase();
  return spellingsOf(entry).some((spelling) => spelling.toLowerCase() === lower);
};

/** The IPA a merged form keeps of its own, e.g. voulez for vouloir; none for the saved spelling itself */
export const formIpa = (entry: WordEntry, spelling: string | undefined): string | undefined => {
  if (!spelling || !entry.formIpas) return undefined;
  const lower = spelling.toLowerCase();
  if (entry.word.toLowerCase() === lower) return undefined;
  const key = Object.keys(entry.formIpas).find((k) => k.toLowerCase() === lower);
  return key ? entry.formIpas[key] || undefined : undefined;
};

/**
 * The IPA saved for a word as a line writes it, to tell by sound whether it was said: the form's own, or the
 * word's where it's written as saved. None for another spelling such as C'è of è, or è's IPA would let "è"
 * pass for the whole of it (LYR-626).
 */
export const writtenIpa = (entry: WordEntry, written: string): string | undefined =>
  formIpa(entry, written) ?? (written.toLowerCase() === entry.word.replace(/[\u2018\u2019]/g, "'").toLowerCase() ? entry.pronunciation : undefined);

/** A word starting with a capital letter that isn't all capitals, e.g. Leben but not RER */
export const isCapitalizedWord = (word: string): boolean => {
  const first = word.charAt(0);
  return first !== first.toLowerCase() && word !== word.toUpperCase();
};

/** Whether a word is spelled exactly as a saved word or one of its forms, capitals included */
export const hasExactSpelling = (entry: WordEntry, word: string): boolean => spellingsOf(entry).includes(word);

/**
 * The saved word in a language that a word is, as saved or as a merged form; the saved spelling wins. A phrase
 * whose words sit apart, e.g. komm … vor, is the phrase saved with its words together first (komm vor), as
 * Look Up saves it and keeps its meaning there
 */
export const findSavedWord = (words: WordEntry[], word: string | undefined, language: string): WordEntry | undefined => {
  if (!word) return undefined;
  const together = phraseTogether(word);
  return (together !== word ? findSavedSpelling(words, together, language) : undefined) ?? findSavedSpelling(words, word, language);
};

const findSavedSpelling = (words: WordEntry[], word: string, language: string): WordEntry | undefined => {
  const lower = word.toLowerCase();
  const inLanguage = words.filter((w) => isSameLanguage(w.language, language));
  // A German noun is its own word, apart from the verb it's spelled like: Leben isn't the saved leben, and
  // leben prefers the lowercase entry when both are saved
  if (isGermanLanguage([language])) {
    const exact = inLanguage.find((w) => w.word === word) ?? inLanguage.find((w) => (w.forms ?? []).includes(word));
    if (exact) return exact;
    if (isCapitalizedWord(word)) return undefined;
    // And a lowercase verb isn't the saved noun: muss isn't Muss
    const lowerCase = inLanguage.find((w) => w.word.toLowerCase() === lower && !isCapitalizedWord(w.word));
    if (lowerCase) return lowerCase;
    return inLanguage.find((w) => spellingsOf(w).some((s) => !isCapitalizedWord(s) && s.toLowerCase() === lower));
  }
  return inLanguage.find((w) => w.word.toLowerCase() === lower) ?? inLanguage.find((w) => hasSpelling(w, word));
};

/**
 * findSavedWord and findCaseTwin for many words at once, e.g. the picked words set in one go (LYR-330): each went
 * through every saved word again, this goes through them once
 */
export function savedWordFinder(words: WordEntry[], language: string) {
  const inLanguage = words.filter((w) => isSameLanguage(w.language, language));
  const german = isGermanLanguage([language]);
  // The first word by each way findSavedSpelling looks, in its order
  const looks = {
    word: new Map<string, WordEntry>(),
    form: new Map<string, WordEntry>(),
    lower: new Map<string, WordEntry>(),
    lowerUncapitalized: new Map<string, WordEntry>(),
    anySpelling: new Map<string, WordEntry>(),
  };
  const withSpelling = new Map<string, WordEntry[]>();
  const first = (map: Map<string, WordEntry>, key: string, entry: WordEntry) => {
    if (!map.has(key)) map.set(key, entry);
  };
  for (const entry of inLanguage) {
    first(looks.word, entry.word, entry);
    for (const form of entry.forms ?? []) first(looks.form, form, entry);
    const lower = entry.word.toLowerCase();
    first(looks.lower, lower, entry);
    if (!isCapitalizedWord(entry.word)) first(looks.lowerUncapitalized, lower, entry);
    for (const spelling of new Set(spellingsOf(entry).map((s) => s.toLowerCase()))) {
      const list = withSpelling.get(spelling);
      if (list) list.push(entry);
      else withSpelling.set(spelling, [entry]);
    }
    for (const spelling of spellingsOf(entry)) {
      if (!german || !isCapitalizedWord(spelling)) first(looks.anySpelling, spelling.toLowerCase(), entry);
    }
  }
  const findSpelling = (word: string): WordEntry | undefined => {
    const lower = word.toLowerCase();
    if (!german) return looks.lower.get(lower) ?? looks.anySpelling.get(lower);
    const exact = looks.word.get(word) ?? looks.form.get(word);
    if (exact) return exact;
    return isCapitalizedWord(word) ? undefined : looks.lowerUncapitalized.get(lower) ?? looks.anySpelling.get(lower);
  };
  return {
    /** findSavedWord */
    find: (word: string | undefined): WordEntry | undefined => {
      if (!word) return undefined;
      const together = phraseTogether(word);
      return (together !== word ? findSpelling(together) : undefined) ?? findSpelling(word);
    },
    /** findCaseTwin */
    twin: (word: string, contexts: readonly WordContext[] | undefined): WordEntry | undefined =>
      findCaseTwin(withSpelling.get(word.toLowerCase()) ?? [], word, language, contexts),
  };
}

const meaningKey = (text: string) => text.trim().toLowerCase();
/** A saved word's meanings, in lowercase, to tell whether two spellings mean the same */
export const meaningsOf = (entry: WordEntry): string[] =>
  [...entry.contexts.map((c) => c.definition), ...(entry.definitions ?? []).map((d) => d.text)]
    .filter((m): m is string => !!m?.trim())
    .map(meaningKey);

/**
 * A German word saved with another case and the same meaning, e.g. er for a line-opening Er, both "he" (LYR-207).
 * German keeps case apart (LYR-10: muss isn't Muss), so only a shared meaning makes them one word: Leben "life" and
 * leben "to live" stay two, and so do Sie "you" and sie "she"
 */
export const findCaseTwin = (
  words: WordEntry[],
  word: string,
  language: string,
  contexts: readonly WordContext[] | undefined
): WordEntry | undefined => {
  if (!isGermanLanguage([language])) return undefined;
  const meanings = new Set(contexts?.map((c) => c.definition).filter((m): m is string => !!m?.trim()).map(meaningKey));
  if (!meanings.size) return undefined;
  const lower = word.toLowerCase();
  return words.find(
    (w) =>
      isSameLanguage(w.language, language) &&
      spellingsOf(w).some((s) => s !== word && s.toLowerCase() === lower) &&
      meaningsOf(w).some((m) => meanings.has(m))
  );
};

/**
 * A word that takes in its case twin's line: the lowercase spelling is the word (er, with Er as a form), unless it's a
 * noun, which keeps its capital; a line it already has isn't added again
 */
export const withCaseTwin = (
  entry: WordEntry,
  spelling: string,
  contexts: readonly WordContext[] | undefined
): Pick<WordEntry, 'word' | 'forms' | 'contexts'> => {
  const added = (contexts ?? []).filter((c) => c.context || c.emoji || c.ipa || c.definition);
  const isNoun = [...entry.contexts, ...added].some((c) => c.partOfSpeech === 'noun');
  const word = !isNoun && isCapitalizedWord(entry.word) && !isCapitalizedWord(spelling) ? spelling : entry.word;
  const forms = [...new Set([...(entry.forms ?? []), entry.word, spelling])].filter((f) => f !== word);
  const seen = new Set(entry.contexts.map(contextKey));
  return { word, forms, contexts: [...entry.contexts, ...added.filter((c) => !seen.has(contextKey(c)))] };
};

/** Other saved words in the same language that could be merged into this one */
export const mergeCandidates = (words: WordEntry[], entry: WordEntry): WordEntry[] =>
  words
    .filter((w) => w.id !== entry.id && isSameLanguage(w.language, entry.language))
    .sort((a, b) => a.word.localeCompare(b.word));

const levelIndex = (entry: WordEntry) => MASTERY_LEVELS.indexOf(entry.masteryLevel ?? 'Seen');
const latest = (...times: (number | undefined)[]) => {
  const known = times.filter((t): t is number => t !== undefined);
  return known.length ? Math.max(...known) : undefined;
};
const contextKey = (c: WordContext) => [c.context, c.songId ?? '', c.occurrence ?? 1, c.definition ?? ''].join('\u0000');

function mergeQuiz(ahead: QuizStats | undefined, behind: QuizStats | undefined): QuizStats | undefined {
  if (!ahead && !behind) return undefined;
  const a = ahead ?? { streak: 0, correct: 0, wrong: 0 };
  const b = behind ?? { streak: 0, correct: 0, wrong: 0 };
  return {
    // The streak toward the next level belongs to the level the word keeps
    streak: a.streak,
    lastCountedDay: a.lastCountedDay,
    correct: a.correct + b.correct,
    wrong: a.wrong + b.wrong,
    lastAnsweredAt: latest(a.lastAnsweredAt, b.lastAnsweredAt),
    lastCorrectAt: latest(a.lastCorrectAt, b.lastCorrectAt),
    lastWrongAt: latest(a.lastWrongAt, b.lastWrongAt),
    // Each skill's last quiz of the two (LYR-209); none when neither form has them
    ...(a.skillAt || b.skillAt ? { skillAt: mergeSkillAt(a.skillAt, b.skillAt) } : {}),
  };
}

function mergeSkillAt(a: QuizStats['skillAt'], b: QuizStats['skillAt']): QuizStats['skillAt'] {
  const merged: NonNullable<QuizStats['skillAt']> = { ...a };
  for (const [skill, at] of Object.entries(b ?? {}) as [keyof typeof merged, number][]) merged[skill] = latest(merged[skill], at);
  return merged;
}

/**
 * One word from two forms saved apart, e.g. voulez into veux: it keeps every context, definition and
 * quiz answer, the higher level, and the merged word's spellings as forms
 */
export function mergeWordEntries(keep: WordEntry, from: WordEntry): WordEntry {
  const ahead = levelIndex(from) > levelIndex(keep) ? from : keep;
  const behind = ahead === keep ? from : keep;
  const seen = new Set(keep.contexts.map(contextKey));
  const contexts = [...keep.contexts, ...from.contexts.filter((c) => !seen.has(contextKey(c)))];
  const definitions = [...(keep.definitions ?? []), ...(from.definitions ?? [])];
  const forms = [...new Set([...(keep.forms ?? []), ...spellingsOf(from)])].filter(
    (form) => form.toLowerCase() !== keep.word.toLowerCase()
  );
  // Each merged word's own IPA stays with its spelling instead of being dropped for the kept word's
  const formIpas: Record<string, string> = { ...(from.formIpas ?? {}), ...(keep.formIpas ?? {}) };
  if (from.pronunciation?.trim() && from.pronunciation.trim() !== keep.pronunciation?.trim()) {
    formIpas[from.word] = from.pronunciation.trim();
  }
  for (const key of Object.keys(formIpas)) if (key.toLowerCase() === keep.word.toLowerCase()) delete formIpas[key];
  const notes = [keep.note, from.note].filter(Boolean);
  return {
    ...keep,
    contexts,
    forms,
    formIpas: Object.keys(formIpas).length ? formIpas : undefined,
    pronunciation: keep.pronunciation || from.pronunciation,
    emoji: keep.emoji ?? from.emoji,
    note: notes.length ? [...new Set(notes)].join('\n') : undefined,
    definitions: definitions.length ? definitions : undefined,
    audio: keep.audio?.length ? keep.audio : from.audio ?? keep.audio,
    masteryLevel: ahead.masteryLevel ?? 'Seen',
    quiz: mergeQuiz(ahead.quiz, behind.quiz),
    ...mergeWordHistories({ ...keep, contexts }, from),
    savedAt: keep.savedAt !== undefined && from.savedAt !== undefined ? Math.min(keep.savedAt, from.savedAt) : keep.savedAt ?? from.savedAt,
    lastLookedUp: Math.max(keep.lastLookedUp, from.lastLookedUp),
  };
}

/**
 * Undoes a merge for one form: it becomes its own word again, taking the contexts whose line has it,
 * e.g. "Vous voulez" for voulez. Quiz answers stay with the word, as they can't be told apart.
 */
export function splitForm(entry: WordEntry, form: string, id: string, now: number): [WordEntry, WordEntry] {
  const hasForm = (c: WordContext) => findWordSpots([c.context], form, () => false).length > 0;
  const moved = entry.contexts.filter(hasForm);
  const kept: WordEntry = {
    ...entry,
    forms: (entry.forms ?? []).filter((f) => f !== form),
    contexts: entry.contexts.filter((c) => !hasForm(c)),
  };
  if (kept.forms!.length === 0) delete kept.forms;
  const ownIpa = formIpa(entry, form);
  if (entry.formIpas) {
    const rest = Object.fromEntries(Object.entries(entry.formIpas).filter(([k]) => k.toLowerCase() !== form.toLowerCase()));
    if (Object.keys(rest).length) kept.formIpas = rest;
    else delete kept.formIpas;
  }
  const split: WordEntry = {
    id,
    word: form,
    language: entry.language,
    pronunciation: ownIpa ?? '',
    contexts: moved,
    lastLookedUp: now,
    savedAt: now,
    masteryLevel: 'Seen',
    history: [{ at: now, level: 'Seen', saved: true }],
  };
  return [kept, split];
}

/** A meaning's first letter in lowercase, e.g. "That" -> "that"; acronyms and names like "TV" or "McDonald's" stay */
export const lowerFirst = (text: string): string =>
  /^\p{Lu}\p{Ll}/u.test(text) || /^\p{Lu}$/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

/** Whether a saved word or any of its meanings starts with a capital that lowercasing would change */
export const hasCapitals = (entry: WordEntry): boolean =>
  entry.word !== entry.word.toLowerCase() ||
  entry.contexts.some((c) => !!c.definition && lowerFirst(c.definition) !== c.definition) ||
  (entry.definitions ?? []).some((d) => lowerFirst(d.text) !== d.text);

/** The word and its meanings in lowercase, e.g. Sodass -> sodass, "That" -> "that" */
export const lowercaseEntry = (entry: WordEntry): WordEntry => ({
  ...entry,
  word: entry.word.toLowerCase(),
  forms: entry.forms?.map((f) => f.toLowerCase()),
  formIpas: entry.formIpas && Object.fromEntries(Object.entries(entry.formIpas).map(([k, v]) => [k.toLowerCase(), v])),
  contexts: entry.contexts.map((c) => (c.definition ? { ...c, definition: lowerFirst(c.definition) } : c)),
  definitions: entry.definitions?.map((d) => ({ ...d, text: lowerFirst(d.text) })),
});

/** The saved words that are forms of this one, e.g. voulez and veux for vouloir */
export const linkedForms = (words: WordEntry[], entry: WordEntry): WordEntry[] =>
  words.filter((w) => w.baseId === entry.id && w.id !== entry.id).sort((a, b) => a.word.localeCompare(b.word));

/** The word a form is linked to, if it is still saved */
export const baseOf = (words: WordEntry[], entry: WordEntry): WordEntry | undefined =>
  entry.baseId ? words.find((w) => w.id === entry.baseId && w.id !== entry.id) : undefined;

/**
 * Links words as forms of a base (or unlinks them when baseId is undefined). Bases stay one level deep: a base that
 * is itself a form links to its own base, and a word that had forms takes them along to its new base.
 */
export function linkForms(words: WordEntry[], ids: string[], baseId: string | undefined): WordEntry[] {
  let target = baseId;
  const seen = new Set<string>();
  while (target && !seen.has(target)) {
    seen.add(target);
    const up = words.find((w) => w.id === target)?.baseId;
    if (!up) break;
    target = up;
  }
  const moving = new Set(ids.filter((id) => id !== target));
  return words.map((w) => {
    if (moving.has(w.id)) {
      if (!target) {
        if (!w.baseId) return w;
        const { baseId: _gone, ...rest } = w;
        return { ...rest, noAutoBase: true };
      }
      const { noAutoBase: _again, ...rest } = w;
      return { ...rest, baseId: target };
    }
    // Forms of a word that became a form follow it to the new base
    if (target && w.baseId && moving.has(w.baseId)) return { ...w, baseId: target };
    return w;
  });
}

/** The other saved words in a word's group: its base and that base's forms, or its own forms; they share contexts */
export const groupMates = (words: WordEntry[], entry: WordEntry): WordEntry[] => {
  const root = baseOf(words, entry) ?? entry;
  return [root, ...linkedForms(words, root)].filter((w) => w.id !== entry.id);
};

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** How alike two spellings are, higher first: a shared start counts most, then few edits, e.g. ganz and ganze */
export function spellingSimilarity(a: string, b: string): number {
  const x = [...plain(a)];
  const y = [...plain(b)];
  let prefix = 0;
  while (prefix < x.length && prefix < y.length && x[prefix] === y[prefix]) prefix++;
  const edits = editDistance(x, y);
  const longest = Math.max(x.length, y.length, 1);
  return prefix * 2 - edits + (1 - edits / longest);
}

/** The words that look like this one (shared start or a few edits away), most alike first */
export const similarWords = (words: WordEntry[], to: string): WordEntry[] =>
  words
    .map((w) => ({ w, score: spellingSimilarity(w.word, to) }))
    .filter(({ w, score }) => score > 0 && (plain(w.word)[0] === plain(to)[0] || score > 2))
    .sort((a, b) => b.score - a.score || a.w.word.localeCompare(b.w.word))
    .map(({ w }) => w);

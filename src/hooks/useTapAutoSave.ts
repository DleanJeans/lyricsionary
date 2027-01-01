import { MutableRefObject, useEffect, useRef, useState } from 'react';
import { isSameLanguage } from '../constants/languages';
import { isGermanLanguage } from '../languages/german';
import { clippedFormIpa } from '../languages/german/ipa';
import { getKoreanStem } from '../languages/korean';
import { getRomanceBaseWord } from '../languages/romance';
import { findSavedWord } from '../utils/wordForms';
import { isWordIgnored, useStore } from '../store/useStore';
import type { WordContext } from '../types';
import { awaitsTapContext, markAutoSaved, savedTapAfter, tapChanges, tapRun } from '../utils/autoSavedWord';
import { matchSavedMeaning, pickDefinition } from '../utils/definitionHighlight';
import { fullFormIsLowercase, lineSpelling, opensLine } from '../utils/lineSpelling';
import { makeKnownListChecker } from '../utils/knownList';
import { normalizePartOfSpeech } from '../utils/partOfSpeech';
import { getFreshPreloadedWord } from '../utils/preloadedIpa';
import { isSplitPhrase, phraseLookupWords } from '../utils/splitPhrases';
import { getWiktionaryDefinitions, getWiktionaryPronunciation, hasWiktionaryEntry, isLowercaseOnlyOnWiktionary } from '../utils/wiktionary';
import { fullFormsFor } from '../utils/phraseEntry';
import { peekSynonyms } from '../utils/meaningSynonyms';

/** Where a tapped word was tapped, kept on the context it's saved with: a song, or a book's place */
export type TapSource = Pick<WordContext, 'songId' | 'songName' | 'bookId' | 'bookTitle' | 'bookAt'>;

/** The tap's place, as line:occurrence:word, so the same word tapped elsewhere is another tap */
export const tapKey = (word: string, lineIndex: number | null, occurrence: number) =>
  `${lineIndex}:${occurrence}:${word.toLowerCase()}`;

export interface TapAutoSaveParams {
  /** The tapped (selected) word, or null with none */
  word: string | null;
  /** The line or sentence it was tapped in, saved as its context */
  line: string | null | undefined;
  lineIndex: number | null;
  occurrence: number;
  /** The line's translation, which picks the meaning it's saved with */
  translationLine?: string;
  /** The song's or book's languages, its main one first; a word is looked up in the first that has it */
  languages: string[] | undefined;
  /** The word is saved already (as the screen finds it) or ignored: nothing is saved */
  saved: boolean;
  ignored: boolean;
  /** Off: a tap saves nothing; a word then saved from its card while selected still gets its line */
  autoSave?: boolean;
  /** The song or book place it's saved from; null while there's none to save it into */
  source: TapSource | null;
  isKorean?: boolean;
  /** An elided word's parts, e.g. j' + vois for j'vois: a word of two or more parts isn't saved whole */
  elidedStartsOf: (word: string) => string[];
  /** The selected word as of the last render, to tell it's been tapped away from while it loads */
  selectedWordRef: MutableRefObject<string | null>;
  /** The word a tap saved as new, which a longer Chinese or Japanese word grown from it replaces */
  autoSavedWordRef: MutableRefObject<string | null>;
  /** The selected word's fetch, which growing a Chinese or Japanese word from it stops */
  wordFetchRef?: MutableRefObject<{ word: string; cancelled: boolean } | null>;
  /** The tap starts or stops loading, for a spinner above the word in the text */
  onLoading?: (key: string, loading: boolean) => void;
  /** A German capitalized word was saved lowercase: the screen selects that spelling, to show it saved */
  onLowercased?: (word: string) => void;
}

/**
 * A word tapped in a song (Learn) or a book (the reader) is looked up on Wiktionary and saved at Seen with
 * the line it was tapped in, once per tap, so both show the saved word's card (score, skills, Look up) in
 * the same sheet. Returns the word whose meaning and IPA are still loading, for its card to show them
 * loading, and the word the tap just saved, for its card to show Saved.
 */
export function useTapAutoSave({
  word: selectedWord,
  line: selectedLine,
  lineIndex: selectedLineIndex,
  occurrence: selectedOccurrence,
  translationLine: selectedTranslationLine,
  languages: activeLanguages,
  saved: selectedWordSaved,
  ignored: selectedWordIgnored,
  autoSave = true,
  source,
  isKorean = false,
  elidedStartsOf,
  selectedWordRef,
  autoSavedWordRef,
  wordFetchRef,
  onLoading,
  onLowercased,
}: TapAutoSaveParams) {
  const songLanguage = activeLanguages?.[0];
  // The tapped word whose meaning and IPA are still being fetched, so its card shows them loading
  const [fetchingWord, setFetchingWord] = useState<string | null>(null);
  // The word a tap just saved, whose card keeps showing Saved until another word is tapped or the card closes
  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);
  useEffect(() => {
    setJustSavedWord(null);
  }, [selectedWord]);
  // The tap whose word was saved, so it isn't saved again when deleted while it stays selected
  const savedTapRef = useRef<string | null>(null);
  // With auto save off, the tap whose word isn't saved yet, to give it its line if its card saves it
  const unsavedTapRef = useRef<string | null>(null);
  useEffect(() => {
    const tap = selectedWord ? tapKey(selectedWord, selectedLineIndex, selectedOccurrence) : null;
    const savedBefore = !!tap && savedTapRef.current === tap;
    savedTapRef.current = savedTapAfter(savedTapRef.current, tap, selectedWordSaved, selectedWordIgnored);
    const unsavedTap = unsavedTapRef.current;
    unsavedTapRef.current = !autoSave && !selectedWordSaved ? tap : null;
    if (!selectedWord || selectedWordIgnored || !songLanguage || !source) return;
    // With auto save off: only a word its card just saved, with no line yet, is looked up
    const run = tapRun(autoSave, selectedWordSaved, unsavedTap === tap, findSavedWord(useStore.getState().words, selectedWord, songLanguage));
    if (run === 'none') return;
    const fromCard = run === 'fromCard';
    // Deleted (e.g. in Word Details, opened over Learn) while this tap still has it selected: left unsaved
    if (savedBefore) return;
    // A word on the known list, e.g. marked known by a vocabulary test, isn't saved by a tap: only its card's
    // Save word or level picker saves it, at 100% on every skill
    if (!fromCard && makeKnownListChecker(useStore.getState().knownLists)(selectedWord, songLanguage)) return;
    // An elided word, e.g. j'vois or l'abîme, isn't saved whole: its parts are tapped and saved on their own
    if (!fromCard && elidedStartsOf(selectedWord).length > 1) return;
    const job = { word: selectedWord, cancelled: false, savedFromCard: fromCard };
    if (wordFetchRef) wordFetchRef.current = job;
    const loadingKey = tapKey(selectedWord, selectedLineIndex, selectedOccurrence);
    onLoading?.(loadingKey, true);
    const doneLoading = () => onLoading?.(loadingKey, false);
    const stillSelected = () => selectedWordRef.current === job.word;
    setFetchingWord(selectedWord);
    // A word Wiktionary doesn't have is saved as what it's about: a Korean word without its particles,
    // e.g. 너 for 너를, or a Spanish or Portuguese verb without its pronouns, e.g. amar for amarte
    const baseWord = (isKorean ? getKoreanStem(selectedWord, { loose: true }) : null) ??
      getRomanceBaseWord(selectedWord, activeLanguages, { loose: true });
    // A song in several languages, e.g. German then French, has each word looked up in the first language that
    // has it, and the word is saved in that language
    let wordLanguage = songLanguage;
    const lookUp = (word: string, language = wordLanguage) => {
      const cached = preloaded(word, language);
      if (cached) return Promise.resolve(cached);
      return Promise.all([getWiktionaryDefinitions(word, language), getWiktionaryPronunciation(word, language)])
        .then(([definitions, pronunciation]) => ({ word, definitions, pronunciation }));
    };
    // What Learn preloaded for the word is used as it is, not asked of Wiktionary again
    const preloaded = (word: string, language?: string) => {
      const cached = getFreshPreloadedWord(songLanguage, word);
      // One read as its lowercase word for a line's translation is decided again by this line's
      if (!cached || cached.spelling || (!cached.ipa && !cached.definitions?.length)) return undefined;
      if (language && !isSameLanguage(cached.language ?? songLanguage, language)) return undefined;
      return {
        word,
        definitions: cached.definitions?.length ? cached.definitions : null,
        // No recordings cached: the saved word's card fetches them, as when Wiktionary gave no answer
        pronunciation: { ipa: cached.ipa ? [cached.ipa] : [], audio: undefined as unknown as [] },
        language: cached.language ?? songLanguage,
      };
    };
    const lookUpInSongLanguages = async (word: string) => {
      const cached = preloaded(word);
      if (cached) {
        wordLanguage = cached.language;
        return cached;
      }
      const languages = activeLanguages?.length ? activeLanguages : [songLanguage];
      let first: Awaited<ReturnType<typeof lookUp>> | undefined;
      for (const language of languages) {
        const found = await lookUp(word, language);
        first ??= found;
        if (found.definitions?.length || found.pronunciation?.ipa.length) {
          wordLanguage = language;
          return found;
        }
        if (job.cancelled) break;
      }
      return first!;
    };
    // A phrase whose words sit apart isn't a page on Wiktionary, e.g. hört … auf
    const firstLookUp = isSplitPhrase(selectedWord)
      ? Promise.resolve({ word: selectedWord, definitions: null, pronunciation: null })
      : lookUpInSongLanguages(selectedWord);
    // The phrase as Wiktionary has it, which it's saved as, with the phrase as written as a form
    let phraseForm: string | undefined;
    // A capitalized word is saved lowercase when Wiktionary only has a page in lowercase, e.g. Vas-y, as Look up
    // does, or when the line's translation has the lowercase word's meaning, e.g. Lange as "long" (LYR-673), or
    // when it opens a line, e.g. Dann; otherwise it's saved as written, e.g. a German noun
    const lowered = selectedWord.toLowerCase();
    const atStart = opensLine(selectedLine, selectedWord) && selectedOccurrence === 1;
    firstLookUp.then(async (found) => {
      if (lowered !== selectedWord && !isSplitPhrase(selectedWord) && !/\s/.test(selectedWord)) {
        // The meaning can't tell: it's found under the lowercase spelling for the capitalized word too
        const lowercaseOnly = await isLowercaseOnlyOnWiktionary(selectedWord);
        const { spelling } = await lineSpelling(selectedWord, wordLanguage, found.definitions ?? [], selectedTranslationLine, atStart);
        if (lowercaseOnly || spelling === 'lower' || (spelling !== 'written' && (atStart || !found.definitions?.length))) {
          const asLower = await lookUp(lowered);
          if (asLower.definitions?.length) found = asLower;
          else if (lowercaseOnly) found = { ...found, word: lowered };
        }
      }
      if (baseWord && !found.definitions?.length) {
        const stemFound = await lookUp(baseWord);
        if (stemFound.definitions?.length) found = stemFound;
      }
      // A German word with its ending dropped, e.g. kauf' for kaufe or kaufen, or find for finde, is saved
      // as written with the meaning of its full form and that form's IPA without the ending. A capitalized one
      // whose line means the lowercase full form is saved lowercase, e.g. Pump' as pump'
      const capitalized = lowered !== selectedWord;
      // Learn may have preloaded a clipped word with its full form's meanings, so it's its page that tells
      const clipped = capitalized && /['’‘]/.test(selectedWord) && (await hasWiktionaryEntry(selectedWord)) === false;
      if (!found.definitions?.length || clipped) {
        for (const candidate of await fullFormsFor(selectedWord, wordLanguage)) {
          if (job.cancelled) break;
          let full = await lookUp(candidate);
          if (!full.definitions?.length) continue;
          let word = selectedWord;
          if (capitalized && await fullFormIsLowercase(candidate, wordLanguage, full.definitions, selectedTranslationLine, atStart)) {
            const asLower = await lookUp(candidate.toLowerCase());
            if (asLower.definitions?.length) {
              full = asLower;
              word = lowered;
            }
          }
          const ipa = [full.pronunciation?.ipa[0], ...(full.pronunciation?.ipa.slice(1) ?? [])]
            .map((i) => (i ? (isGermanLanguage([wordLanguage]) ? clippedFormIpa(selectedWord, i) : i) : undefined)).find(Boolean);
          found = {
            word,
            definitions: full.definitions,
            pronunciation: { ...(full.pronunciation ?? { audio: [] }), ipa: ipa ? [ipa] : [], audio: [] },
          };
          break;
        }
      }
      // A phrase whose words sit apart, or a German verb with its particle, as Wiktionary has it:
      // aufhören for hört … auf or "hört auf", "turn off" for turn … off
      if (!found.definitions?.length && /\s/.test(selectedWord)) {
        for (const candidate of await phraseLookupWords(selectedWord, wordLanguage, isGermanLanguage([wordLanguage]))) {
          if (job.cancelled) break;
          const phraseFound = await lookUp(candidate);
          if (phraseFound.definitions?.length) {
            found = phraseFound;
            phraseForm = selectedWord;
            break;
          }
        }
      }
      return found;
    }).then(({ word: savedWord, definitions, pronunciation }) => {
      doneLoading();
      if (job.cancelled) return;
      setFetchingWord((word) => (word === job.word ? null : word));
      // Saved or ignored from elsewhere while it loaded in the background
      {
        const { words: savedWords, ignoredWords: ignored } = useStore.getState();
        // Ignored while it loaded, even with the word still selected: it isn't saved after all
        if (isWordIgnored(ignored, job.word, songLanguage)) return;
        if (!job.savedFromCard && !stillSelected() && findSavedWord(savedWords, savedWord, wordLanguage)) return;
      }
      // A saved word's own meaning that's in the translation comes first, e.g. "truck" for "trucks"
      const known = matchSavedMeaning(findSavedWord(useStore.getState().words, savedWord, wordLanguage)?.contexts ?? [], selectedTranslationLine);
      const synonyms = definitions?.length ? peekSynonyms(definitions, wordLanguage) : [];
      const answer = known?.definition ?? (definitions?.length ? pickDefinition(definitions, selectedTranslationLine, synonyms) ?? definitions[0].text : undefined);
      const context: WordContext = {
        context: selectedLine ?? '',
        definition: answer,
        partOfSpeech: known?.partOfSpeech ?? (answer ? normalizePartOfSpeech([...(definitions ?? []), ...synonyms].find((d) => d.text === answer)?.partOfSpeech) : undefined),
        ...source,
        translation: selectedTranslationLine || undefined,
        fromSong: !!selectedLine,
        occurrence: selectedOccurrence,
      };
      // Saved from its card while loading: it gets the line, meaning and IPA, unless removed again since
      if (job.savedFromCard) {
        const entry = findSavedWord(useStore.getState().words, job.word, songLanguage);
        if (!entry || entry.contexts.length) return;
        const changes = tapChanges(entry, { word: savedWord, context, ipa: pronunciation?.ipa[0], audio: pronunciation?.audio });
        void useStore.getState().updateWordEntry(entry.id, { ...changes, language: wordLanguage }).then(() => {
          if (changes.word && stillSelected() && isGermanLanguage([wordLanguage])) onLowercased?.(changes.word);
        });
        return;
      }
      // A phrase of two or more words, e.g. "give up", is saved only when Wiktionary has it; otherwise
      // its card stays unsaved for the NEW badge to save it
      if (/\s/.test(savedWord.trim()) && !definitions?.length) return;
      // Its dictionary form on the known list isn't saved by a tap either, e.g. a lowercase word opening a line
      if (makeKnownListChecker(useStore.getState().knownLists)(savedWord, wordLanguage)) return;
      // Without Wiktionary's answer the saved word's card fetches the IPA and recordings itself
      if (stillSelected()) {
        autoSavedWordRef.current = savedWord;
        markAutoSaved(savedWord, wordLanguage);
      }
      const { updateWordEntry, addOrUpdateWord } = useStore.getState();
      const addForm = async () => {
        const entry = phraseForm && findSavedWord(useStore.getState().words, savedWord, wordLanguage);
        if (entry && phraseForm) await updateWordEntry(entry.id, { forms: [...(entry.forms ?? []), phraseForm] });
      };
      // A phrase's dictionary form saved before, e.g. aufhören, takes it as another form, keeping its level
      const saved = phraseForm ? findSavedWord(useStore.getState().words, savedWord, wordLanguage) : undefined;
      if (saved) {
        autoSavedWordRef.current = null;
        void updateWordEntry(saved.id, { contexts: [...saved.contexts, context] }).then(addForm).then(() => stillSelected() && setJustSavedWord(savedWord));
        return;
      }
      void addOrUpdateWord(savedWord, wordLanguage, pronunciation?.ipa[0], [context], 'Seen', pronunciation?.audio)
        .then(addForm)
        .then(() => {
          if (!stillSelected()) return;
          // German keeps case apart, so the capitalized selection wouldn't show the lowercase word as saved
          if (savedWord !== job.word && savedWord === job.word.toLowerCase() && isGermanLanguage([wordLanguage])) onLowercased?.(savedWord);
          else setJustSavedWord(savedWord);
        });
    }, doneLoading);
    // Tapping another word (or closing the card) lets it keep loading, as does saving it from its card; the
    // same word tapped again or ignored meanwhile stops it
    return () => {
      if (selectedWordRef.current === job.word) {
        const { words: savedWords, ignoredWords: ignored } = useStore.getState();
        if (awaitsTapContext(findSavedWord(savedWords, job.word, songLanguage), isWordIgnored(ignored, job.word, songLanguage))) job.savedFromCard = true;
        else job.cancelled = true;
      }
      if (job.cancelled) doneLoading();
      if (wordFetchRef && wordFetchRef.current === job) wordFetchRef.current = null;
      setFetchingWord(null);
    };
    // Saved once per tap, with the line it was tapped in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWord, selectedWordSaved, selectedWordIgnored, songLanguage, selectedLineIndex, selectedOccurrence]);

  return { fetchingWord, justSavedWord };
}

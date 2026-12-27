import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { meaningKey } from '../utils/wordMeanings';
import { guessedPoints } from '../utils/skills';
import { takesGuessedMeaning, type GuessSense } from '../utils/meaningGuess';
import type { PartOfSpeech } from '../utils/partOfSpeech';

export interface OtherMeaning {
  text: string;
  partOfSpeech?: PartOfSpeech;
}

/** How a guess went: what it filled Meaning to (0 for a miss) and what was typed or picked */
export interface GuessResult {
  tap: string;
  points: 0 | 50 | 100;
  given: string;
  /** The meaning typed, when it is right but isn't the one asked about */
  other?: OtherMeaning;
  /** The word as it was before the answer, where its bars move from */
  before: WordEntry;
  /** The answer's time in the history, so "My answer was right" takes its place */
  at?: number;
}

/**
 * A new word's card asks for its meaning before showing it (LYR-335): while the saved word's Meaning is
 * 0%, on the phone's word card, in songs and books. `pending` keeps the meaning off the card and page.
 */
export function useMeaningGuess({ entry, sense, tap, enabled, coolingDown = false }: {
  entry: WordEntry | null | undefined;
  sense: GuessSense | null;
  /** The tapped spot, so the next tap asks afresh */
  tap: string | null;
  enabled: boolean;
  /** A newly saved word isn't asked (useQuizCooldown); an answer already given stays */
  coolingDown?: boolean;
}) {
  const guessMeaning = useStore((s) => s.guessMeaning);
  const [answered, setResult] = useState<GuessResult | null>(null);
  // The spot whose quiz was skipped on the phone (LYR-537)
  const [skipped, setSkipped] = useState<string | null>(null);
  // Closing the card or tapping elsewhere lets the answer and the skip go
  useEffect(() => {
    setResult((r) => (r && r.tap !== tap ? null : r));
    setSkipped((s) => (s !== tap ? null : s));
  }, [tap]);
  const result = answered && answered.tap === tap && answered.before.id === entry?.id ? answered : null;
  const key = sense ? meaningKey(sense.answer) : undefined;
  const active = enabled && !!tap && skipped !== tap && !!entry && !!sense && (!!result || (!coolingDown && guessedPoints(entry, key) === 0));

  const updateWordEntry = useStore((s) => s.updateWordEntry);

  const answer = (points: 0 | 50 | 100, given: string, other?: OtherMeaning) => {
    if (!tap || !entry) return;
    // The line keeps the meaning typed for it, saved first so the answer counts for that meaning
    const line = other && sense?.context;
    const taken = line && takesGuessedMeaning(line, other.text) ? meaningKey(other.text) : undefined;
    if (line && taken) {
      void updateWordEntry(entry.id, {
        contexts: entry.contexts.map((c) => (c === line ? { ...c, definition: other.text, partOfSpeech: other.partOfSpeech, definitionAt: undefined, hideAbove: undefined } : c)),
      });
    }
    const before = result?.before ?? entry;
    const replaces = result?.at;
    setResult({ tap, points, given, before, other });
    void guessMeaning(entry.id, points, taken ?? key, replaces).then((at) =>
      setResult((r) => (r && r.tap === tap ? { ...r, at } : r)));
  };

  /** Leaves the quiz for the card with its meaning, without an answer, so no score changes */
  const skip = () => setSkipped(tap);

  return { active, pending: active && !result, result: active ? result : null, answer, skip };
}

import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { meaningKey } from '../utils/wordMeanings';
import { guessedPoints } from '../utils/skills';
import type { GuessSense } from '../utils/meaningGuess';

/** How a guess went: what it filled Meaning to (0 for a miss) and what was typed or picked */
export interface GuessResult {
  tap: string;
  points: 0 | 50 | 100;
  given: string;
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
  // Closing the card or tapping elsewhere lets the answer go
  useEffect(() => {
    setResult((r) => (r && r.tap !== tap ? null : r));
  }, [tap]);
  const result = answered && answered.tap === tap && answered.before.id === entry?.id ? answered : null;
  const key = sense ? meaningKey(sense.answer) : undefined;
  const active = enabled && !!tap && !!entry && !!sense && (!!result || (!coolingDown && guessedPoints(entry, key) === 0));

  const answer = (points: 0 | 50 | 100, given: string) => {
    if (!tap || !entry) return;
    const before = result?.before ?? entry;
    const replaces = result?.at;
    setResult({ tap, points, given, before });
    void guessMeaning(entry.id, points, key, replaces).then((at) =>
      setResult((r) => (r && r.tap === tap ? { ...r, at } : r)));
  };

  return { active, pending: active && !result, result: active ? result : null, answer };
}

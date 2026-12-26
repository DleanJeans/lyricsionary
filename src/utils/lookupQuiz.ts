/**
 * What a tapped word's panel shows on wide screens (LYR-444): the meaning quiz comes before the Word Editor,
 * where the phone's card would ask it. 'loading' while a new word is first looked up, as the quiz may follow.
 */
export type LookupStep = 'loading' | 'quiz' | 'editor';

export function lookupStep(s: {
  isWide: boolean;
  /** A word is tapped */
  tapped: boolean;
  /** The Word Editor was opened for this tap (Skip, or nothing to ask): it stays, whatever changes in it */
  opened: boolean;
  /** The quiz asks, or shows its result */
  asking: boolean;
  /** The tap is saving the word as a new one: not saved yet, and neither ignored nor known */
  saving: boolean;
  /** The meaning is in sight */
  givenAway: boolean;
}): LookupStep {
  if (!s.isWide || !s.tapped || s.opened) return 'editor';
  if (s.asking) return 'quiz';
  return s.saving && !s.givenAway ? 'loading' : 'editor';
}

/** How long an unsaved word that isn't being looked up (anymore) may still turn up saved */
export const SAVE_GRACE_MS = 400;

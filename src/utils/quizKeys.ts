/** Wide web: what a key does on a pick quiz. 1-9 picks that option, Enter checks the picked one */
export type QuizKeyAction = { type: 'pick'; index: number } | { type: 'check' } | null;

export function quizKeyAction(key: string, optionCount: number): QuizKeyAction {
  if (key === 'Enter') return { type: 'check' };
  if (/^[1-9]$/.test(key)) {
    const index = Number(key) - 1;
    return index < optionCount ? { type: 'pick', index } : null;
  }
  return null;
}

/** Web: Enter on an answered quiz goes to the next one. Not while a field has focus unless the answer was shown a moment ago (the Enter that submitted a typed answer must not also skip it) */
export function enterGoesNext(o: {
  key: string;
  repeat?: boolean;
  inField: boolean;
  answered: boolean;
  blocked: boolean;
  msSinceAnswer: number;
}): boolean {
  if (o.key !== 'Enter' || o.repeat || !o.answered || o.blocked) return false;
  // The Enter that submitted a typed answer (focus still in the field) must not also skip it
  return !o.inField || o.msSinceAnswer > 250;
}

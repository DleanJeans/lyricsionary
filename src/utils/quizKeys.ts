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

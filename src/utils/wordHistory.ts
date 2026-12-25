import type { MasteryLevel, WordEntry, WordEvent } from '../types';
import { daysBetween } from './days';
import { foldedMemory, mergeMemory, type MemoryWord } from './memory';
import { LEVEL_SCORE, renamedMeaning, type SkillWord } from './skills';

/** A word keeps its most recent events, enough for its page without growing the saved words without end */
export const MAX_HISTORY = 100;

/** Down to MAX_HISTORY: the oldest line boosts go first, so answers stay; then the oldest of the rest */
const capHistory = (events: WordEvent[]): WordEvent[] => {
  let over = events.length - MAX_HISTORY;
  if (over <= 0) return events;
  return events.filter((e) => !(e.boost && over-- > 0)).slice(-MAX_HISTORY);
};

/** A first try at a quiz: what right and wrong counts are made of */
export const isAnswer = (e: WordEvent) => !!e.kind && !e.retry;

type HistoryChanges = Pick<WordEntry, 'history' | 'memory'>;

/** A word's history cut down to MAX_HISTORY, with the answers that leave it kept in its memory's checkpoint */
function capped(word: MemoryWord, events: WordEvent[]): HistoryChanges {
  const history = capHistory(events);
  const kept = new Set(history);
  const dropped = events.filter((e) => isAnswer(e) && !kept.has(e));
  const memory = dropped.length ? foldedMemory(word, dropped) : word.memory;
  return { history, ...(memory ? { memory } : {}) };
}

/** What a new event changes on a word. Saving one goes through this, so an answer dropped to make room isn't forgotten */
export const withWordEvent = (word: MemoryWord, event: WordEvent): HistoryChanges => capped(word, [...(word.history ?? []), event]);

/** Two forms' events as one word's */
export function mergeWordHistories(keep: WordEntry, from: WordEntry): HistoryChanges {
  const events = [...(keep.history ?? []), ...(from.history ?? [])].sort((x, y) => x.at - y.at);
  return events.length ? capped({ contexts: keep.contexts, memory: mergeMemory(keep.memory, from.memory) }, events) : { history: undefined };
}

/** A meaning's answers follow it when its definition is edited, like its progress (rekeySenses) */
export function rekeyHistory(before: SkillWord, after: WordEntry): HistoryChanges {
  const { history, memory } = after;
  const renamed = renamedMeaning(before, after);
  if (!renamed) return { history, memory };
  const { from, to } = renamed;
  const result: HistoryChanges = {
    history: history?.some((e) => e.meaningKey === from) ? history.map((e) => (e.meaningKey === from ? { ...e, meaningKey: to } : e)) : history,
    memory,
  };
  if (memory?.meanings[from]) {
    const { [from]: moved, ...rest } = memory.meanings;
    result.memory = { ...memory, meanings: { ...rest, [to]: moved } };
  }
  return result;
}

/** A quiz answer's event, leaving out what it doesn't have */
export const answerEvent = ({ at, kind, correct, type, hinted, hints, meaningKey, seconds, retry }: WordEvent): WordEvent => ({
  at,
  kind,
  correct,
  ...(type ? { type } : {}),
  ...(hinted ? { hinted } : {}),
  ...(hints ? { hints } : {}),
  ...(meaningKey ? { meaningKey } : {}),
  ...(seconds !== undefined ? { seconds } : {}),
  ...(retry ? { retry } : {}),
});

/** The event for a level picked by hand, or none when it didn't change */
export const levelChangeEvent = (before: MasteryLevel | undefined, after: MasteryLevel | undefined, at: number): WordEvent | null =>
  after && after !== (before ?? 'Seen') ? { at, level: after } : null;

export function describeWordEvent(event: WordEvent, quizLabel?: string): string {
  if (event.boost) {
    const { from, to, by } = event.boost;
    const speaking = event.boost.skill === 'speaking';
    return `${speaking ? 'Speaking' : 'Meaning'} +${to - from} (${from}→${to})${speaking ? ', from saying the whole line' : by ? `, from filling in ${by}` : ''}`;
  }
  if (event.saved) return `Saved at ${LEVEL_SCORE[event.level ?? 'Seen']}`;
  if (event.kind) {
    const result = event.correct ? 'right' : 'wrong';
    const hint = event.hinted ? ', with a hint' : '';
    const retry = event.retry ? ', asked again' : '';
    // Answers recorded before quiz types were kept only know their kind
    const answer = quizLabel
      ? `${quizLabel}: ${result}${hint}${retry}`
      : `${event.kind === 'meaning' ? 'Meaning quiz' : 'Lyric quiz'}: ${result}${hint}${retry}`;
    return event.level ? `${answer}, now ${LEVEL_SCORE[event.level]}` : answer;
  }
  return `Set to ${event.level ? LEVEL_SCORE[event.level] : '0%'}`;
}

/** "Today", "Yesterday", "3 days ago" or the date, for the history list */
export function formatEventDay(at: number, now: number): string {
  const days = daysBetween(at, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: days > 300 ? 'numeric' : undefined });
}

/** How often and when the word was answered wrong, e.g. "Wrong once · yesterday", or null if never (LYR-167) */
/** How often a word was answered wrong, "Missed once" / "Missed 3 times", for the quiz's Top #n pill (LYR-189); none if never */
export function missedCountLabel(entry: Pick<WordEntry, 'quiz'>): string | null {
  const wrong = entry.quiz?.wrong ?? 0;
  return wrong > 0 ? `Missed ${wrong === 1 ? 'once' : `${wrong} times`}` : null;
}

export function wrongNoteOf(entry: Pick<WordEntry, 'quiz'>, now = Date.now()): string | null {
  const wrong = entry.quiz?.wrong ?? 0;
  if (wrong <= 0) return null;
  return `Wrong ${wrong === 1 ? 'once' : `${wrong} times`}${entry.quiz?.lastWrongAt ? ` · ${formatEventDay(entry.quiz.lastWrongAt, now).toLowerCase()}` : ''}`;
}

import type { WordEntry, WordEvent } from '../src/types';
import { describeWordEvent, formatEventDay, levelChangeEvent, MAX_HISTORY, mergeWordHistories, withWordEvent } from '../src/utils/wordHistory';

describe('word history', () => {
  it('keeps the most recent events', () => {
    let history: WordEvent[] | undefined;
    for (let i = 0; i < MAX_HISTORY + 5; i++) ({ history } = withWordEvent({ contexts: [], history }, { at: i, kind: 'meaning', correct: true }));
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history![0].at).toBe(5);
  });

  it('merges two histories in time order', () => {
    const word = (history?: WordEvent[]) => ({ contexts: [], history }) as unknown as WordEntry;
    expect(mergeWordHistories(word([{ at: 3 }]), word([{ at: 1 }, { at: 5 }])).history!.map((e) => e.at)).toEqual([1, 3, 5]);
    expect(mergeWordHistories(word(), word([])).history).toBeUndefined();
  });

  it('only notes a level picked by hand when it changed', () => {
    expect(levelChangeEvent('Seen', 'Seen', 1)).toBeNull();
    expect(levelChangeEvent(undefined, undefined, 1)).toBeNull();
    expect(levelChangeEvent(undefined, 'Known', 1)).toEqual({ at: 1, level: 'Known' });
  });

  it('describes each kind of event', () => {
    expect(describeWordEvent({ at: 0, saved: true, level: 'Seen' })).toBe('Saved at 0%');
    expect(describeWordEvent({ at: 0, kind: 'lyric', correct: false })).toBe('Lyric quiz: wrong');
    expect(describeWordEvent({ at: 0, kind: 'meaning', correct: true, level: 'Recognized' })).toBe('Meaning quiz: right, now 25%');
    expect(describeWordEvent({ at: 0, level: 'Known' })).toBe('Set to 100%');
  });

  it('says how long ago a day was', () => {
    const now = new Date(2026, 9, 31, 12).getTime();
    expect(formatEventDay(now - 1000, now)).toBe('Today');
    expect(formatEventDay(new Date(2026, 9, 30, 23).getTime(), now)).toBe('Yesterday');
    expect(formatEventDay(new Date(2026, 9, 27, 9).getTime(), now)).toBe('4 days ago');
  });
});

describe('quiz type in history', () => {
  it('names the quiz type and the hint, and keeps the old text without a type', () => {
    expect(describeWordEvent({ at: 1, kind: 'lyric', correct: false, type: 'lyric-typed', hinted: true }, 'Fill in the blank: type')).toBe('Fill in the blank: type: wrong, with a hint');
    expect(describeWordEvent({ at: 1, kind: 'meaning', correct: true })).toBe('Meaning quiz: right');
  });
});

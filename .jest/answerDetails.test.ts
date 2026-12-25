import { readFileSync } from 'node:fs';
import { useStore } from '../src/store/useStore';
import { answerTimer } from '../src/utils/answerTimer';
import { answerReachedWord } from '../src/utils/pendingQuizSaves';
import { rebuildReviews, timesAskedThisWeek } from '../src/utils/reviewLog';
import { describeWordEvent, isAnswer, MAX_HISTORY, mergeWordHistories, withWordEvent } from '../src/utils/wordHistory';
import { mergeWords } from '../src/services/sync/records';
import { meaningKeys } from '../src/utils/skills';
import type { WordEntry, WordEvent } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

const word = (more: Partial<WordEntry> = {}): WordEntry => ({
  id: 'w',
  word: 'Bank',
  language: 'German',
  pronunciation: '',
  contexts: [{ context: 'Auf der Bank', definition: 'bench' }],
  lastLookedUp: 0,
  ...more,
});
const twoMeanings = () => word({ contexts: [{ context: 'Auf der Bank', definition: 'bench' }, { context: 'Geld zur Bank', definition: 'bank' }] });
const saved = () => useStore.getState().words[0];
const last = () => saved().history![saved().history!.length - 1];

describe('what a quiz answer keeps (LYR-279)', () => {
  beforeEach(() => useStore.setState({ words: [word()], activity: {} }));

  it('keeps the hints and the time', async () => {
    await useStore.getState().recordQuizAnswer('w', 'meaning', true, 0.25, true, 'meaning', 'bench', 0, { hints: 2, seconds: 3.4 });
    expect(last()).toMatchObject({ kind: 'meaning', correct: true, type: 'meaning', hinted: true, hints: 2, seconds: 3.4 });
    // One meaning: nothing to tell apart
    expect(last()).not.toHaveProperty('meaningKey');
  });

  it('keeps a time of 0 and leaves out what it was not given', async () => {
    await useStore.getState().recordQuizAnswer('w', 'meaning', true, 1, false, 'meaning', undefined, 0, { seconds: 0 });
    expect(last().seconds).toBe(0);
    expect(last()).not.toHaveProperty('hints');
    await useStore.getState().recordQuizAnswer('w', 'meaning', true);
    expect(last()).not.toHaveProperty('seconds');
  });

  it('keeps the meaning asked about on a word with several', async () => {
    useStore.setState({ words: [twoMeanings()] });
    const bank = meaningKeys(twoMeanings())[1];
    await useStore.getState().recordQuizAnswer('w', 'meaning', true, 1, false, 'meaning', 'bank');
    expect(last().meaningKey).toBe(bank);
    await useStore.getState().recordLineAnswer('line-translate', [{ id: 'w', correct: true }], 'Geld zur Bank', { seconds: 12 });
    expect(last()).toMatchObject({ type: 'line-translate', meaningKey: bank, seconds: 12 });
  });

  it('keeps the hints of a word said after the answer', async () => {
    await useStore.getState().recordSayIt('w', 1);
    expect(last()).toMatchObject({ type: 'say-word', hinted: true, hints: 1 });
  });

  it('writes a retry for a second miss, which is not counted again', async () => {
    await useStore.getState().recordQuizAnswer('w', 'meaning', false, 1, false, 'meaning');
    await useStore.getState().recordRetryMiss('w', 'meaning', 'meaning', 'bench', { seconds: 2 });
    expect(last()).toMatchObject({ kind: 'meaning', correct: false, type: 'meaning', retry: true, seconds: 2 });
    const history = saved().history!;
    expect(history.filter(isAnswer)).toHaveLength(1);
    expect(timesAskedThisWeek(saved())).toBe(1);
    expect(rebuildReviews([saved()])[0].items).toHaveLength(1);
    // A retry long after its first try still doesn't make a review of its own
    expect(rebuildReviews([word({ history: [{ at: 1, kind: 'meaning', correct: false, retry: true }] })])).toEqual([]);
    expect(answerReachedWord({ history: [{ at: 5, kind: 'meaning', correct: false, retry: true }] }, 1)).toBe(false);
    expect(describeWordEvent(last(), 'Pick the meaning')).toBe('Pick the meaning: wrong, asked again');
  });

  it('loads and merges events saved without the new fields', () => {
    const old: WordEvent[] = [{ at: 1, kind: 'meaning', correct: true }];
    const newer: WordEvent[] = [...old, { at: 2, kind: 'lyric', correct: false, retry: true, seconds: 4, hints: 1, meaningKey: 'bench' }];
    expect(mergeWords(word({ history: old }), word({ history: newer })).history).toEqual(newer);
    expect(describeWordEvent(old[0])).toBe('Meaning quiz: right');
  });
});

describe('trimming a full history (LYR-279)', () => {
  const answer = (at: number): WordEvent => ({ at, kind: 'meaning', correct: true });
  const boost = (at: number): WordEvent => ({ at, boost: { skill: 'meaning', from: 0, to: 10 } });

  const added = (history: WordEvent[], event: WordEvent) => withWordEvent(word({ history }), event).history!;

  it('drops the oldest boosts before any answer', () => {
    let history: WordEvent[] = [answer(0), boost(1), boost(2)];
    for (let i = 3; i < MAX_HISTORY; i++) history.push(answer(i));
    history = added(history, answer(MAX_HISTORY));
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history.slice(0, 2).map((e) => e.at)).toEqual([0, 2]);
    history = added(added(history, answer(MAX_HISTORY + 1)), answer(MAX_HISTORY + 2));
    expect(history.some((e) => e.boost)).toBe(false);
    expect(history[0].at).toBe(3);
  });

  it('does the same when two histories are merged', () => {
    const answers = Array.from({ length: MAX_HISTORY }, (_, i) => answer(i + 10));
    expect(mergeWordHistories(word({ history: answers }), word({ history: [boost(1000)] })).history).toEqual(answers);
  });
});

describe('the answer timer (LYR-279)', () => {
  it('counts from ready to the first letter, or the last pick', () => {
    const typed = answerTimer();
    typed.ready(1000);
    typed.act(3450);
    typed.act(9000);
    expect(typed.seconds()).toBe(2.5);
    const picked = answerTimer();
    picked.ready(0);
    picked.pick(2000);
    picked.pick(5000);
    expect(picked.seconds()).toBe(5);
  });

  it('gives none when answered before ready, dropped, or left before the answer', () => {
    const early = answerTimer();
    early.act(10);
    early.ready(20);
    expect(early.seconds()).toBeUndefined();
    const background = answerTimer();
    background.ready(0);
    background.drop();
    background.act(10);
    expect(background.seconds()).toBeUndefined();
    const left = answerTimer();
    left.ready(0);
    left.away();
    left.act(10);
    expect(left.seconds()).toBeUndefined();
  });

  it('keeps the time when left only before it was ready, or after the answer', () => {
    const t = answerTimer();
    t.away();
    t.ready(0);
    t.act(1500);
    t.away();
    t.drop();
    expect(t.seconds()).toBe(1.5);
  });

  it('is wired into the quizzes', () => {
    const read = (path: string) => readFileSync(path, 'utf8');
    expect(read('src/components/WordQuiz.tsx')).toContain('useAnswerTimer({ waiting: awaitsAudio || hidden, resumed: restored })');
    expect(read('src/components/ReviewSession.tsx')).toContain('awaitsAudio={listen && !heard}');
    expect(read('src/components/ReviewSession.tsx')).toContain('value={!!resume && index === 0}');
    expect(read('src/screens/LearnScreen.tsx')).toContain('<QuizAwayContext.Provider value={!inQuiz}>');
  });
});

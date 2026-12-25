import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';
import { gradeOf, mergeMemory, nextCheckAt, recallAt, rememberWords, skillChecks, wordMemory, type MemoryWord } from '../src/utils/memory';
import { SKILL_TYPES } from '../src/utils/skills';
import { MAX_HISTORY, mergeWordHistories, rekeyHistory, withWordEvent } from '../src/utils/wordHistory';
import { mergeWords } from '../src/services/sync/records';
import type { WordEntry, WordEvent } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = DAY / 24;
const T0 = new Date(2026, 0, 1, 8).getTime();
const model = FSRS7Model.create({ config: { weights: FSRS7_DEFAULT_WEIGHTS } });

const answer = (day: number, type: string | undefined, correct = true, more: Partial<WordEvent> = {}): WordEvent => ({ at: T0 + day * DAY, kind: 'lyric', type, correct, ...more });
const line = (definition: string) => ({ context: `une ligne ${definition}`, definition });
const word = (history: WordEvent[], more: Partial<WordEntry> = {}): WordEntry => ({
  id: 'w', word: 'mot', language: 'French', pronunciation: 'mo', contexts: [line('word')], lastLookedUp: 0, audio: [{ url: 'a.mp3' }] as WordEntry['audio'], history, ...more,
});

describe('grades', () => {
  it('is Again when wrong, Hard with a hint, Good otherwise', () => {
    expect(gradeOf(answer(0, 'lyric', false))).toBe(1);
    expect(gradeOf(answer(0, 'lyric-typed-blind', true, { hinted: true, seconds: 1 }))).toBe(2);
    expect(gradeOf(answer(0, 'lyric-typed-blind'))).toBe(3);
    expect(gradeOf(answer(0, 'lyric-typed-blind', true, { seconds: 11 }))).toBe(3);
    expect(gradeOf(answer(0, undefined))).toBe(3);
  });

  it('is Easy only for a quick answer typed or said on a hard quiz', () => {
    expect(gradeOf(answer(0, 'lyric-typed-blind', true, { seconds: 10 }))).toBe(4);
    expect(gradeOf(answer(0, 'say-gap-blind', true, { seconds: 3 }))).toBe(4);
    expect(gradeOf(answer(0, 'lyric-typed', true, { seconds: 3 }))).toBe(3);
    // A quick pick can be a lucky guess
    expect(gradeOf(answer(0, 'lyric-blind', true, { seconds: 1 }))).toBe(3);
    expect(gradeOf(answer(0, 'meaning', true, { seconds: 1 }))).toBe(3);
  });
});

describe('memory of a word', () => {
  it("is what ts-fsrs gives for each skill's own answers", () => {
    const history = [
      answer(0, 'lyric'),
      answer(0.2, 'lyric-listen-typed', false),
      answer(1, 'lyric-typed', true, { hinted: true }),
      answer(4, 'say-gap-blind', true, { seconds: 2 }),
      answer(9, 'lyric-listen-typed'),
    ];
    const forward = (...steps: [day: number, rating: number][]) => {
      const state = model.forward({ history: steps.map(([day, rating], i) => ({ rating: rating as 1, deltaT: i ? day - steps[i - 1][0] : 0 })) }).at(-1)!;
      return { ...state, at: T0 + steps.at(-1)![0] * DAY };
    };
    const { meanings, skills } = wordMemory(word(history));
    const close = (a: object, b: object) => {
      for (const [key, value] of Object.entries(b)) expect((a as Record<string, number>)[key]).toBeCloseTo(value, 6);
    };
    close(meanings.word, forward([0, 3], [1, 2], [4, 4]));
    // The miss on Hear the word is Listening's alone, so Writing starts a day in
    close(skills.listening!, forward([0.2, 1], [9, 3]));
    close(skills.writing!, forward([1, 2], [9, 3]));
    close(skills.speaking!, forward([4, 4]));
  });

  it('leaves out retries, boosts and level changes, and counts old answers as Meaning', () => {
    const extra: WordEvent[] = [
      answer(1, 'say-word', false, { retry: true }),
      { at: T0 + 2 * DAY, boost: { skill: 'speaking', from: 0, to: 10 } },
      { at: T0 + 3 * DAY, level: 'Known' },
    ];
    const memory = wordMemory(word([answer(0, undefined), ...extra]));
    expect(memory.skills).toEqual({});
    expect(memory.meanings.word.at).toBe(T0);
  });

  it('asks again a day later at the soonest, and falls to the target by the next check', () => {
    const missed = wordMemory(word([answer(0, 'lyric', false)])).meanings.word;
    expect(nextCheckAt(missed)).toBe(T0 + DAY);
    const right = wordMemory(word([answer(0, 'lyric')])).meanings.word;
    expect((nextCheckAt(right) - T0) / DAY).toBeCloseTo(4.78, 2);
    expect(recallAt(right, nextCheckAt(right))).toBeCloseTo(0.9, 2);
    expect(nextCheckAt(right, 0.8)).toBeGreaterThan(nextCheckAt(right));
  });

  it('checks a word always answered right on days 24, 37, 115 and 161 after 100%', () => {
    // Three quizzes a day, 5 hours apart, the way Review asks them
    const climb = ['meaning', 'lyric', 'lyric-blind', 'meaning-ipa', 'meaning-listen', 'lyric-listen', 'lyric-listen-typed', 'lyric-typed', 'say-word', 'lyric-typed-blind', 'say-gap', 'say-word-blind', 'say-gap-blind'];
    let w = word(climb.map((type, i) => answer(Math.floor(i / 3) + ((i % 3) * 5 * HOUR) / DAY, type)));
    const full = w.history!.at(-1)!.at;
    const days: number[] = [];
    while (days.length < 4) {
      const checks = skillChecks(w);
      const day = Math.ceil((Math.min(...checks.map((c) => c.next!)) - full) / DAY);
      const due = checks.filter((c) => c.next! <= full + day * DAY).map((c) => c.skill);
      // The hard quiz that covers the most skills due; these two cover all four
      const covers = (id: string) => SKILL_TYPES.find((t) => t.id === id)!.skills.filter((s) => due.includes(s)).length;
      const type = covers('say-gap-blind') > covers('lyric-listen-typed') ? 'say-gap-blind' : 'lyric-listen-typed';
      days.push(day);
      w = { ...w, ...withWordEvent(w, { at: full + day * DAY, kind: 'lyric', type, correct: true }) };
    }
    expect(days).toEqual([24, 37, 115, 161]);
  });

  it("goes by the word's refresh for a skill never answered, and leaves out skills that don't count", () => {
    const byHand = word([], { refresh: { step: 0, next: 123 } });
    expect(skillChecks(byHand).map((c) => [c.skill, c.next])).toEqual([['meaning', 123], ['listening', 123], ['writing', 123], ['speaking', 123]]);
    const checked = skillChecks({ ...byHand, history: [answer(0, 'lyric')] });
    expect(checked[0].next).toBe(nextCheckAt(checked[0].memory!));
    expect(checked[1]).toEqual({ skill: 'listening', next: 123 });
  });

  it('works out many words in steps', async () => {
    const words = Array.from({ length: 5 }, (_, i) => word([answer(i, 'lyric')]));
    let pauses = 0;
    await rememberWords(words, async () => void pauses++, 0);
    expect(pauses).toBe(5);
    expect(wordMemory(words[0])).toBe(wordMemory(words[0]));
  });
});

describe('several meanings', () => {
  const contexts = [line('bank'), line('bench')];
  const asked = (day: number, meaningKey: string | undefined, correct = true) => answer(day, 'lyric', correct, meaningKey ? { meaningKey } : {});

  it('has a memory for each; an answer naming none is about the first, and one about a meaning since removed counts for none', () => {
    const memory = wordMemory(word([asked(0, undefined), asked(1, 'bench', false), asked(2, 'gone')], { contexts }));
    expect(Object.keys(memory.meanings)).toEqual(['bank', 'bench']);
    expect(memory.meanings.bank.at).toBe(T0);
    expect(skillChecks(word([asked(1, 'bench')], { contexts })).slice(0, 2).map((c) => [c.meaning, !!c.memory])).toEqual([['bank', false], ['bench', true]]);
  });

  it('keeps its answers when its definition is edited, in the history and the checkpoint', () => {
    const before = word([asked(0, 'bench')], { contexts, memory: { at: 5, skills: {}, meanings: { bench: { stability: 1, stabilityFast: 1, difficulty: 5, at: 5 } } } });
    const after = { ...before, contexts: [line('bank'), line('seat')] };
    const changes = rekeyHistory(before, after);
    expect(changes.history![0].meaningKey).toBe('seat');
    expect(Object.keys(changes.memory!.meanings)).toEqual(['seat']);
    expect(rekeyHistory(before, before).history).toBe(before.history);
  });
});

describe('answers that no longer fit in the history', () => {
  const types = ['lyric', 'lyric-listen-typed', 'say-gap-blind', 'lyric-typed'];
  const events = Array.from({ length: MAX_HISTORY + 30 }, (_, i) => answer(i, types[i % 4], i % 7 !== 0));
  const saved = (list: WordEvent[], from: MemoryWord = word([])) => list.reduce<WordEntry>((w, e) => ({ ...w, ...withWordEvent(w, e) }), from as WordEntry);

  it('stay in the memory, which is the same as from every answer', () => {
    const w = saved(events);
    expect(w.history).toHaveLength(MAX_HISTORY);
    expect(w.memory!.at).toBe(events[29].at);
    expect(wordMemory(w)).toEqual(wordMemory(word(events)));
  });

  it('are not counted twice when undoing brings one back', () => {
    const full = saved(events.slice(0, MAX_HISTORY));
    const undone = { ...full, ...withWordEvent(full, events[MAX_HISTORY]), history: full.history };
    expect(undone.memory).toBeDefined();
    expect(wordMemory(undone)).toEqual(wordMemory(full));
  });

  it('take no checkpoint when only boosts leave', () => {
    const boosts: WordEvent[] = [{ at: 1, boost: { skill: 'meaning', from: 0, to: 10 } }];
    expect(saved(events.slice(0, MAX_HISTORY), word(boosts)).memory).toBeUndefined();
  });

  it('survive a sync with a device that still has them, or one that dropped fewer', () => {
    const all = wordMemory(word(events));
    const here = saved(events);
    const behind = saved(events.slice(0, MAX_HISTORY + 10));
    for (const other of [behind, word(events.slice(0, MAX_HISTORY))]) {
      expect(wordMemory(mergeWords(here, other))).toEqual(all);
      expect(wordMemory(mergeWords(other, here))).toEqual(all);
    }
  });

  it('are kept when two forms become one word', () => {
    const merged = mergeWordHistories(word(events.slice(0, 80)), word(events.slice(80)));
    expect(merged.history).toHaveLength(MAX_HISTORY);
    expect(wordMemory({ ...word([]), ...merged })).toEqual(wordMemory(word(events)));
    expect(mergeMemory(undefined, undefined)).toBeUndefined();
  });
});

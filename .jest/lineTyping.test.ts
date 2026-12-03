import type { WordEntry } from '../src/types';
import { checkLineTyping, lineTypingSetup } from '../src/utils/lineTyping';
import { afterLineAnswer, carryFromLevel, setSpeakingOff, skillPoints, skillScores, type SkillCarry } from '../src/utils/skills';

const start = new Date(2026, 11, 3, 10).getTime();
const LINE = 'Wir laufen durch den kalten Regen';

const word = (w: string, carry: SkillCarry, extra: Partial<WordEntry> = {}): WordEntry =>
  ({
    id: w,
    word: w,
    language: 'German',
    pronunciation: 'x',
    contexts: [{ context: LINE, songId: 's1', definition: 'x' }],
    lastLookedUp: 0,
    audio: [{}],
    skillCarry: carry,
    ...extra,
  }) as unknown as WordEntry;

const half = { meaning: { easy: 2, hard: 0 }, listening: { easy: 1, hard: 0 } };
const words = [word('laufen', half), word('durch', half), word('kalten', half), word('Regen', half), word('wir', carryFromLevel('Known'))];
const find = (w: string) => words.find((x) => x.word.toLowerCase() === w.toLowerCase());

beforeEach(() => setSpeakingOff([]));

describe('lineTypingSetup', () => {
  it('scores the saved words under 100% when every word is saved or ignored', () => {
    const setup = lineTypingSetup(LINE, find, (w) => w === 'den');
    expect(setup?.graded.map((g) => g.entry.word)).toEqual(['laufen', 'durch', 'kalten', 'Regen']);
    expect(setup?.slots.map((s) => s.scored)).toEqual([false, true, true, false, true, true]);
  });

  it('skips a line with a word neither saved nor ignored', () => {
    expect(lineTypingSetup(LINE, find, () => false)).toBeNull();
  });

  it('skips a line with a word under 50% Meaning, or under 25% Listening when it has a recording', () => {
    const weak = [word('laufen', { meaning: { easy: 1, hard: 0 }, listening: { easy: 1, hard: 0 } }), ...words.slice(1)];
    expect(lineTypingSetup(LINE, (w) => weak.find((x) => x.word.toLowerCase() === w.toLowerCase()), (w) => w === 'den')).toBeNull();
    const deaf = [word('laufen', { meaning: { easy: 2, hard: 0 } }), ...words.slice(1)];
    expect(lineTypingSetup(LINE, (w) => deaf.find((x) => x.word.toLowerCase() === w.toLowerCase()), (w) => w === 'den')).toBeNull();
    // Without a recording Listening doesn't count, since the line itself is heard
    const silent = [word('laufen', { meaning: { easy: 2, hard: 0 } }, { audio: [] }), ...words.slice(1)];
    expect(lineTypingSetup(LINE, (w) => silent.find((x) => x.word.toLowerCase() === w.toLowerCase()), (w) => w === 'den')).not.toBeNull();
  });

  it('skips a line where no more than half the words are under 100%', () => {
    const known = words.map((w) => (w.word === 'laufen' || w.word === 'durch' ? word(w.word, carryFromLevel('Known')) : w));
    expect(lineTypingSetup(LINE, (w) => known.find((x) => x.word.toLowerCase() === w.toLowerCase()), (w) => w === 'den')).toBeNull();
  });
});

describe('checkLineTyping', () => {
  it('marks each scored word, ignoring case, punctuation and accents', () => {
    const setup = lineTypingSetup(LINE, find, (w) => w === 'den')!;
    const { verdicts } = checkLineTyping(LINE, 'wir LAUFEN durch, den kalte regen!', setup.graded);
    expect(verdicts).toEqual([
      { id: 'laufen', correct: true },
      { id: 'durch', correct: true },
      { id: 'kalten', correct: false },
      { id: 'Regen', correct: true },
    ]);
  });
});

describe('afterLineAnswer', () => {
  it('moves a right word along in each skill the line counts toward, and takes points from a wrong one', () => {
    const w = word('laufen', half);
    const right = { ...w, ...afterLineAnswer(w, 'line-listen', true, start) };
    expect(skillPoints(right, 'listening')).toBeGreaterThan(skillPoints(w, 'listening')!);
    expect(skillPoints(right, 'writing')).toBeGreaterThan(skillPoints(w, 'writing') ?? 0);
    const wrong = { ...w, ...afterLineAnswer(w, 'line-translate', false, start) };
    expect(skillScores(wrong).meaning).toBeLessThan(skillScores(w).meaning!);
    const back = { ...right, ...afterLineAnswer(right, 'line-listen', false, start + 1000) };
    expect(skillPoints(back, 'listening')).toBe(skillPoints(w, 'listening'));
  });
});

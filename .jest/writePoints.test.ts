import type { WordEntry } from '../src/types';
import { setSpeakingOff, skillPoints } from '../src/utils/skills';
import { compareWriting, builtFromWords } from '../src/utils/writeCompare';
import { writeGains } from '../src/utils/writePoints';

const word = (w: string): WordEntry =>
  ({ id: w, word: w, language: 'German', pronunciation: 'x', contexts: [], lastLookedUp: 0, audio: [{}], skillCarry: {} }) as unknown as WordEntry;

const now = new Date(2026, 11, 8, 10).getTime();
beforeEach(() => setSpeakingOff([]));

describe('Write mode points under words', () => {
  const read = compareWriting('Ich liebe dich', 'Ich liebe dich');

  it('gives a typed word Writing and Meaning points', () => {
    const gains = writeGains([word('liebe')], read, 'German', now);
    expect(gains).toHaveLength(1);
    expect(gains[0].skills.map((s) => s.skill).sort()).toEqual(['meaning', 'writing']);
    for (const s of gains[0].skills) expect(s.to).toBeGreaterThan(s.from);
  });

  it('gives a word built from tiles only Meaning', () => {
    const gains = writeGains([word('liebe')], builtFromWords(read), 'German', now);
    expect(gains[0].skills.map((s) => s.skill)).toEqual(['meaning']);
  });

  it('lists a maxed word with +0 and skips words not saved', () => {
    const full = { ...word('liebe'), skillCarry: { meaning: { easy: 2, hard: 2 } } } as WordEntry;
    expect(skillPoints(full, 'meaning')).toBe(100);
    const gains = writeGains([full], read, 'German', now);
    // Still listed, with +0 on the full skill
    expect(gains[0].skills).toEqual([expect.objectContaining({ skill: 'writing' }), { skill: 'meaning', from: 100, to: 100 }]);
    expect(writeGains([], read, 'German', now)).toEqual([]);
  });
});

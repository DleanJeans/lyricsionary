import { readFileSync } from 'node:fs';
import type { WordEntry } from '../src/types';
import { askableSkillMask, askableTypes, carryFromLevel, skillMask, SKILLS, SKILL_TYPES, type Skill } from '../src/utils/skills';
import { countsForSkills, dueCountsByLanguage, dueTally, tallyBySkills } from '../src/utils/reviewQuiz';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 19, 12).getTime();

// Every set of ticked skills the picker allows (at least one), plus all four as "no filter"
const SUBSETS: Skill[][] = [];
for (let m = 1; m < 1 << SKILLS.length; m++) SUBSETS.push(SKILLS.filter((_, i) => m & (1 << i)));

/** A small seeded random, so the words are the same on every run */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

const LEVELS = [undefined, 'Seen', 'Recognized', 'Recalled', 'Known'] as const;
const LANGS = ['French', 'German', 'Spanish'];

/** Saved words with every mix of answered quiz types, carried levels, recordings, IPA and refreshes */
function makeWords(n: number, random = seeded(42)): WordEntry[] {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  return Array.from({ length: n }, (_, i) => {
    const quizTypes: Record<string, { correct: boolean; at: number }> = {};
    for (const t of SKILL_TYPES) {
      if (random() < 0.35) quizTypes[t.id] = { correct: random() < 0.7, at: now - Math.floor(random() * 3) * DAY };
    }
    const level = pick(LEVELS);
    return {
      id: `w${i}`,
      word: `mot${i}`,
      language: pick(LANGS),
      pronunciation: random() < 0.6 ? '/mo/' : '',
      audio: random() < 0.5 ? [{ url: 'a.mp3' }] : undefined,
      contexts: random() < 0.9 ? [{ context: `la mot${i}`, definition: `word ${i}`, songId: 's1' }] : [],
      lastLookedUp: 0,
      quizTypes,
      skillCarry: level ? carryFromLevel(level) : undefined,
      refresh: random() < 0.15 ? { step: 0, next: now - (random() < 0.5 ? DAY : -DAY) } : undefined,
    } as unknown as WordEntry;
  });
}

describe('askableSkillMask (LYR-160: the skill toggles count from it)', () => {
  it('has a ticked skill exactly when askableTypes has a type for those skills', () => {
    for (const w of makeWords(600)) {
      const mask = askableSkillMask(w, now);
      for (const skills of SUBSETS) {
        expect(!!(mask & skillMask(skills)), `${w.id} ${skills.join('+')}`).toBe(askableTypes(w, now, skills).length > 0);
      }
    }
  });
});

describe('counting the review picker from a tally (LYR-160)', () => {
  it('gives the same due counts as dueCountsByLanguage for every set of ticked skills', () => {
    const words = makeWords(800, seeded(7));
    const excluded = (l: string) => l === 'Spanish';
    const tally = dueTally(words, now, excluded);
    expect(countsForSkills(tally, undefined)).toEqual(dueCountsByLanguage(words, now, excluded));
    for (const skills of SUBSETS) {
      expect(countsForSkills(tally, skills), skills.join('+')).toEqual(dueCountsByLanguage(words, now, excluded, skills));
    }
  });

  it('counts a review’s own words by language for the ticked skills', () => {
    const words = makeWords(300, seeded(3));
    const tally = tallyBySkills(words, now);
    for (const skills of SUBSETS) {
      const expected: Record<string, number> = {};
      for (const w of words) if (askableTypes(w, now, skills).length) expected[w.language] = (expected[w.language] ?? 0) + 1;
      expect(countsForSkills(tally, skills)).toEqual(expected);
    }
    const all: Record<string, number> = {};
    for (const w of words) all[w.language] = (all[w.language] ?? 0) + 1;
    expect(countsForSkills(tally)).toEqual(all);
  });

  it('works the tally out once, not again on each toggle', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    // LYR-177: the due tally comes a frame after the picker draws (dueTallyKept), still not tied to the toggles
    const tallyMemo = src.slice(src.indexOf('const [savedTally, setSavedTally]'), src.indexOf('const tallied = useMemo('));
    expect(tallyMemo).toContain('dueTallyKept(');
    expect(src).toMatch(/function dueTallyKept[\s\S]*?dueTally\(/);
    expect(tallyMemo).not.toContain('skillsPicked');
    expect(src).not.toContain('dueCountsByLanguage(');
    // The counts under the languages no longer go through the review's words with askableTypes on each draw
    const counts = src.slice(src.indexOf('const counts: Record<string, number>'), src.indexOf('const total = picked.reduce'));
    expect(counts).not.toContain('askableTypes');
  });
});

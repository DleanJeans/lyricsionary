import type { WordEntry } from '../src/types';
import { askableTypes, skillsForSetting } from '../src/utils/skills';
import { dueCountsByLanguage, dueWords, skillFilter, toggleSkill, isReviewSkills, DEFAULT_REVIEW_SKILLS } from '../src/utils/reviewQuiz';

const now = new Date(2026, 11, 8, 12).getTime();
const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id,
  word: `mot${id}`,
  language: 'French',
  pronunciation: '',
  contexts: [{ context: `la mot${id}`, definition: 'meaning', songId: 's1' }],
  lastLookedUp: 0,
  ...extra,
});

describe('review skill filter', () => {
  it('asks only the types that belong to the ticked skills', () => {
    const w = word('1');
    const types = askableTypes(w, now, ['meaning']);
    expect(types.length).toBeGreaterThan(0);
    expect(types.every((t) => t.skills[0] === 'meaning')).toBe(true);
    // Writing waits for Meaning to be full, so alone it has nothing to ask yet
    expect(askableTypes(w, now, ['writing'])).toEqual([]);
  });

  it('skips words whose ticked skills are already 100%', () => {
    const full = word('1');
    const meaningFull = { ...full, ...skillsForSetting(full, 'meaning', 100, now) };
    const fresh = word('2');
    expect(dueWords([meaningFull, fresh], now, [meaningFull, fresh], ['meaning']).map((w) => w.id)).toEqual(['2']);
    expect(dueCountsByLanguage([meaningFull, fresh], now, () => false, ['meaning'])).toEqual({ French: 1 });
    // With every skill ticked the word is still due for its other skills
    expect(dueCountsByLanguage([meaningFull, fresh], now)).toEqual({ French: 2 });
  });

  it('has no filter with all four ticked, and keeps the last tick', () => {
    expect(skillFilter(DEFAULT_REVIEW_SKILLS)).toBeUndefined();
    expect(skillFilter(['meaning', 'speaking'])).toEqual(['meaning', 'speaking']);
    expect(toggleSkill(DEFAULT_REVIEW_SKILLS, 'speaking')).toEqual(['meaning', 'listening', 'writing']);
    expect(toggleSkill(['writing'], 'writing')).toEqual(['writing']);
    expect(toggleSkill(['meaning'], 'listening')).toEqual(['meaning', 'listening']);
  });

  it('only accepts a saved list of known skills', () => {
    expect(isReviewSkills(['meaning'])).toBe(true);
    expect(isReviewSkills([])).toBe(false);
    expect(isReviewSkills(['dancing'])).toBe(false);
  });
});

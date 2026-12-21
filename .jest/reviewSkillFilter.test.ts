import type { WordEntry } from '../src/types';
import { askableTypes, skillsForSetting } from '../src/utils/skills';
import { extraPool, dueCountsByLanguage, dueWords, skillFilter, toggleSkill, isReviewSkills, DEFAULT_REVIEW_SKILLS } from '../src/utils/reviewQuiz';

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

describe('more words after a review', () => {
  it('only offers words with a quiz left for the ticked skills', () => {
    const full = word('1');
    const meaningFull = { ...full, ...skillsForSetting(full, 'meaning', 100, now) };
    const open = word('2');
    const pool = (skills?: ('meaning' | 'listening' | 'writing' | 'speaking')[]) =>
      extraPool([meaningFull, open, word('3', { language: 'German' })], new Set(), new Set(['French']), () => false, now, skills).map((w) => w.id);
    expect(pool()).toEqual(['1', '2']);
    expect(pool(['meaning'])).toEqual(['2']);
  });
});

describe('review count with a ticked skill (LYR-198)', () => {
  it('asks every due word, also one whose only line uses it in another sense', async () => {
    const { reviewItems } = await import('../src/utils/reviewQuiz');
    // faro saved as "lighthouse" from "Ô Faro", whose translation is "O Faro"
    const faro = word('f', { word: 'faro', language: 'Italian', contexts: [{ context: 'Ô Faro', definition: 'lighthouse', songId: 's1' }] });
    const others = ['casa|house', 'mare|sea', 'notte|night', 'cuore|heart'].map((p, i) => {
      const [w, d] = p.split('|');
      return word(`o${i}`, { word: w, language: 'Italian', contexts: [{ context: `la ${w}`, definition: d, songId: 's2' }] });
    });
    const songs = [{ id: 's1', songName: 'Mare Nero', originalLyrics: 'Ô Faro', originalLanguages: ['Italian'], translations: [{ language: 'English', lyrics: 'O Faro' }] }] as never[];
    const all = [faro, ...others];
    const due = dueWords([faro], now, all, ['meaning']);
    expect(due).toHaveLength(1);
    const made = [...reviewItems(due, all, () => 0, new Map(), songs, undefined, { keepOrder: true, skills: ['meaning'] })];
    expect(made.map((m) => m.entry.id)).toEqual(['f']);
    expect(made[0].line).toBeUndefined();
  });
});

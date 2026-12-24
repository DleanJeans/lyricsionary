import { readFileSync } from 'fs';
import { SKILLS, isMarkedKnown, skillPoints, skillsForAll, setSpeakingOff, wordScore, meaningScores, type SkillWord } from '../src/utils/skills';

const now = new Date(2026, 11, 23, 3).getTime();
const word: SkillWord = {
  language: 'German',
  pronunciation: 'ʃlɔs',
  audio: [{}],
  contexts: [
    { context: 'Das Schloss am See', definition: 'castle' },
    { context: 'Der Schlüssel passt nicht ins Schloss', definition: 'lock' },
  ],
};

beforeEach(() => setSpeakingOff([]));

describe('setting all skills from the score ring', () => {
  it('a word set to 100% from the ring without quizzes counts as marked known (LYR-310)', () => {
    expect(isMarkedKnown({ ...word, ...skillsForAll(word, 100, now) })).toBe(true);
    expect(isMarkedKnown({ ...word, ...skillsForAll(word, 50, now) })).toBe(false);
  });

  it('sets every skill and meaning to 100, 50 or 0', () => {
    let w: SkillWord = word;
    for (const value of [100, 50, 0] as const) {
      w = { ...w, ...skillsForAll(w, value, now) };
      expect(SKILLS.map((s) => skillPoints(w, s))).toEqual(SKILLS.map(() => value));
      expect(meaningScores(w).map((m) => m.points)).toEqual([value, value]);
      expect(wordScore(w)).toBe(value);
      expect(!!w.refresh).toBe(value === 100);
    }
  });

  it('opens right-aligned buttons from the ring, on Word Details and the word card', () => {
    const src = (p: string) => readFileSync(`src/${p}`, 'utf8');
    expect(src('components/WordSkills.tsx')).toContain("setEditing((e) => (e === 'all' ? null : 'all'))");
    expect(src('components/WordSkills.tsx')).toContain("segSetEnd: { alignSelf: 'flex-end' }");
    expect(src('screens/WordLookupScreen.tsx')).toContain('setAllWordSkills(existingWord.id, value)');
    expect(src('components/WordCard.tsx')).toContain('setAllWordSkills(item.id, value)');
  });
});

import { readFileSync } from 'fs';
import { useStore } from '../src/store/useStore';
import { flushWrites } from '../src/services/storageWrites';
import { isMarkedKnown, pickedChangeText, skillPoints, skillState, setSpeakingOff, wordScore } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

const src = (path: string) => readFileSync(`${__dirname}/../src/${path}`, 'utf8');

// LYR-317: pick mode's "Set to" sets skill percentages, not the old levels
describe('Set to on picked words', () => {
  beforeEach(() => {
    setSpeakingOff([]);
    useStore.setState({ words: [{ id: 'a', word: 'Haus', language: 'de', pronunciation: '', contexts: [], lastLookedUp: 0, masteryLevel: 'Seen' }], ignoredWords: [], activity: {} });
  });

  const picked = [
    { word: 'Haus', savedId: 'a', context: { context: 'x' } },
    { word: 'blau', context: { context: 'rot und blau', songId: 's' } },
  ];

  it('sets every skill on saved and new words; 100% without quizzes counts as marked known', async () => {
    const done = useStore.getState().setPickedWordsSkills(picked, 'de', { value: 100 });
    for (const w of useStore.getState().words) {
      expect(wordScore(w)).toBe(100);
      expect(isMarkedKnown(w)).toBe(true);
      expect(w.masteryLevel).toBe('Known');
    }
    await flushWrites();
    await done;
  });

  it('sets one skill on all of them', async () => {
    const done = useStore.getState().setPickedWordsSkills(picked, 'de', { skill: 'meaning', value: 50 });
    for (const w of useStore.getState().words) {
      expect(skillPoints(w, 'meaning')).toBe(50);
      expect(skillPoints(w, 'writing') ?? 0).toBe(0); // null when the word has nothing to ask it from
    }
    await flushWrites();
    await done;
  });

  it('shows the average, and lights a button only when all are at it', () => {
    const half = { word: 'a', language: 'de', contexts: [], skillCarry: { meaning: { easy: 2, hard: 0 } } };
    const none = { word: 'b', language: 'de', contexts: [] };
    expect(skillState([half, none], 'meaning')).toMatchObject({ counted: true, points: 25, same: -1, locked: false });
    expect(skillState([half, half], 'meaning').same).toBe(50);
    expect(skillState([none], 'listening').counted).toBe(false);
    expect(pickedChangeText(1, { value: 100 })).toBe('Set 1 word to 100%');
    expect(pickedChangeText(3, { skill: 'meaning', value: 50 })).toBe('Set Meaning of 3 words to 50%');
  });

  it('has no level names in the menu or the Anki chips', () => {
    expect(src('components/PickWordsBar.tsx')).not.toMatch(/MASTERY_LEVELS|onSetLevel/);
    expect(src('components/PickWordsBar.tsx')).toContain('<PickedSkillBars');
    expect(src('components/AnkiExport.tsx')).toContain('{LEVEL_RANGES[level]}');
  });
});

import { readFileSync } from 'fs';
import { offerUndo, undoOf, UNDO_MS } from '../src/components/barUndo';
import { useStore } from '../src/store/useStore';
import { flushWrites } from '../src/services/storageWrites';
import { setSpeakingOff, skillPoints, wordScore } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

const src = (path: string) => readFileSync(`src/${path}`, 'utf8');
const word = () => useStore.getState().words[0];

// LYR-569: every skill % is set as on the Meanings tab, by tapping its bar, with Undo
describe('tapping a bar sets a skill, everywhere', () => {
  beforeEach(() => {
    setSpeakingOff([]);
    useStore.setState({ words: [{ id: 'a', word: 'Haus', language: 'de', pronunciation: '', contexts: [], lastLookedUp: 0, masteryLevel: 'Seen' }], ignoredWords: ['blau'].map((w) => ({ word: w, language: 'de' })) as any, activity: {} });
  });

  it('has no 0 / 50 / 100% buttons on the skill bars anymore', () => {
    const skills = src('components/WordSkills.tsx');
    expect(skills).not.toMatch(/SKILL_SETTINGS|SetButtons|segSet:/);
    expect(skills).toContain('barTapValue(value, half)');
  });

  it('draws the Total bar in two halves like the others', () => {
    expect(src('components/WordSkills.tsx')).toContain('<SplitScoreBar score={score} from={from} />');
  });

  it('gives back what undoes a skill, and all of them', async () => {
    const undoMeaning = await useStore.getState().setWordSkill('a', 'meaning', 50);
    expect(skillPoints(word(), 'meaning')).toBe(50);
    const undoAll = await useStore.getState().setAllWordSkills('a', 100);
    expect(wordScore(word())).toBe(100);
    await undoAll!();
    expect(skillPoints(word(), 'meaning')).toBe(50);
    await undoMeaning!();
    expect(wordScore(word())).toBe(0);
    expect(word().masteryLevel).toBe('Seen');
    await flushWrites();
  });

  it('undoes picked words from the toast, unsaving the new ones', async () => {
    const before = word();
    const done = useStore.getState().setPickedWordsSkills(
      [{ word: 'Haus', savedId: 'a', context: { context: 'x' } }, { word: 'blau', context: { context: 'rot und blau' } }],
      'de',
      { value: 100 }
    );
    await flushWrites();
    const undo = await done;
    expect(useStore.getState().words).toHaveLength(2);
    await undo!();
    expect(useStore.getState().words).toEqual([before]);
    expect(useStore.getState().ignoredWords).toHaveLength(1);
    await flushWrites();
    expect(src('screens/LearnScreen.tsx')).toContain('onUndo={undoMarked');
    expect(src('screens/ReadScreen.tsx')).toContain('toastUndo.run()');
  });

  it('an Undo lasts a moment, goes back to before the first tap and takes back what was set after', () => {
    vi.useFakeTimers();
    const ran: string[] = [];
    offerUndo('w', 'meaning', () => ran.push('first'));
    offerUndo('w', 'writing', () => ran.push('writing'));
    offerUndo('w', 'meaning', () => ran.push('second'));
    undoOf('w', 'meaning')!();
    expect(ran).toEqual(['first']);
    expect(undoOf('w', 'writing')).toBeUndefined();
    offerUndo('w', 'writing', () => {});
    vi.advanceTimersByTime(UNDO_MS);
    expect(undoOf('w', 'writing')).toBeUndefined();
    vi.useRealTimers();
  });
});

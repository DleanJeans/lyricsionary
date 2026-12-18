import { readFileSync } from 'node:fs';
import { useStore } from '../src/store/useStore';
import { afterPaint } from '../src/utils/afterPaint';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

describe('afterPaint (Mark 100%: the tap is drawn before the save)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('runs the work after the next frame, not during the tap', async () => {
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => frames.push(cb));
    const work = vi.fn(() => 'saved');
    const done = afterPaint(work);
    expect(work).not.toHaveBeenCalled();
    frames.forEach((f) => f());
    expect(work).not.toHaveBeenCalled();
    await expect(done).resolves.toBe('saved');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('passes on a failed save', async () => {
    await expect(afterPaint(() => { throw new Error('full'); })).rejects.toThrow('full');
    await expect(afterPaint(() => Promise.reject(new Error('later')))).rejects.toThrow('later');
  });
});

describe('saving a word marked 100% changes the store once', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {}, ignoredWords: [], knownLists: { french: ['maison', 'chat'] }, knownBatches: [] }));

  it('takes a known-list word off the list in the same change that saves it', async () => {
    const changes: { words: boolean; knownLists: boolean }[] = [];
    const off = useStore.subscribe((state, prev) =>
      changes.push({ words: state.words !== prev.words, knownLists: state.knownLists !== prev.knownLists }));
    await useStore.getState().addOrUpdateWord('maison', 'French', undefined, undefined, 'Known');
    off();
    expect(changes.filter((c) => c.words)).toEqual([{ words: true, knownLists: true }]);
    expect(useStore.getState().knownLists.french).toEqual(['chat']);
    expect(useStore.getState().words[0].masteryLevel).toBe('Known');
  });

  it('counts the save at once, without waiting for the words to be written', async () => {
    const saving = useStore.getState().addOrUpdateWord('chien', 'French', undefined, undefined, 'Known');
    expect(useStore.getState().words.map((w) => w.word)).toEqual(['chien']);
    expect(useStore.getState().activity).not.toEqual({});
    await saving;
    expect(useStore.getState().knownLists.french).toEqual(['maison', 'chat']);
  });
});

describe('a changed word draws only what shows it', () => {
  it('keeps the words out of the app root, so a save does not draw every screen again', () => {
    const app = readFileSync('App.tsx', 'utf8');
    const root = app.slice(app.indexOf('function AppContent()'));
    expect(root).not.toMatch(/useStore\(\(s\) => s\.words\)/);
    expect(app).toMatch(/<NotificationSchedules ready=\{dataLoaded\} \/>/);
  });

  it('draws a Words card again only when its props change', () => {
    expect(readFileSync('src/components/WordCard.tsx', 'utf8')).toMatch(/export default React\.memo\(WordCard\)/);
  });

  it('shows the Mark 100% toast without waiting for the save', () => {
    const screen = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
    const markKnown = screen.slice(screen.indexOf('const markKnown = '), screen.indexOf('const undoKnown = '));
    expect(markKnown).not.toMatch(/\bawait\b/);
    expect(markKnown).toMatch(/afterPaint\(/);
    expect(screen).toMatch(/const FrequencyRow = React\.memo\(/);
  });
});

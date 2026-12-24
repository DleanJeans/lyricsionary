import { useStore } from '../src/store/useStore';
import { skillPoints, wordScore } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

const batch = { id: 'b1', language: 'french', at: 0, words: ['maison', 'chat'], source: 'Vocabulary test' };

describe('saving and deleting a word on the known list', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {}, ignoredWords: [], knownLists: { french: ['maison', 'chat'] }, knownBatches: [batch] }));

  it('saves a known word at 100% on every skill and takes it off the list', async () => {
    await useStore.getState().addOrUpdateWord('maison', 'French', undefined, [], 'Known');
    const entry = useStore.getState().words[0];
    expect(wordScore(entry)).toBe(100);
    expect(entry.masteryLevel).toBe('Known');
    expect(useStore.getState().knownLists.french).toEqual(['chat']);
  });

  it('starts a known word with one skill set by hand from 100% on the others', async () => {
    await useStore.getState().addOrUpdateWord('chat', 'French', undefined, undefined, 'Known');
    await useStore.getState().setWordSkill(useStore.getState().words[0].id, 'meaning', 50);
    const entry = useStore.getState().words[0];
    expect(skillPoints(entry, 'meaning')).toBe(50);
    expect(skillPoints(entry, 'writing')).toBe(100);
    expect(useStore.getState().knownLists.french).toEqual(['maison']);
  });

  it('puts a deleted word back on the known list it came from', async () => {
    await useStore.getState().addOrUpdateWord('maison', 'French', undefined, [], 'Seen');
    expect(useStore.getState().knownLists.french).toEqual(['chat']);
    await useStore.getState().deleteWord(useStore.getState().words[0].id);
    expect(useStore.getState().knownLists.french).toEqual(['chat', 'maison']);
  });

  it('puts words deleted together back, but not one never on the list or ignored', async () => {
    await useStore.getState().addOrUpdateWord('maison', 'French');
    await useStore.getState().addOrUpdateWord('chat', 'French');
    await useStore.getState().addOrUpdateWord('chien', 'French');
    useStore.setState({ ignoredWords: [{ word: 'chat', language: 'French' }] });
    await useStore.getState().deleteWords(useStore.getState().words.map((w) => w.id));
    expect(useStore.getState().knownLists.french).toEqual(['maison']);
  });

  it('keeps a deleted single word at 100% known even when no batch listed it', async () => {
    await useStore.getState().addOrUpdateWord('vie', 'French', undefined, [], 'Known');
    await useStore.getState().addOrUpdateWord('chien', 'French', undefined, [], 'Seen');
    await useStore.getState().deleteWords(useStore.getState().words.map((w) => w.id));
    expect(useStore.getState().knownLists.french).toEqual(['maison', 'chat', 'vie']);
  });

  it('takes a restored word off the list again', async () => {
    await useStore.getState().addOrUpdateWord('maison', 'French');
    const entry = useStore.getState().words[0];
    await useStore.getState().deleteWord(entry.id);
    await useStore.getState().restoreWord(entry);
    expect(useStore.getState().knownLists.french).toEqual(['chat']);
  });
});

import { useStore } from '../src/store/useStore';
import { findCaseTwin, findSavedWord } from '../src/utils/wordForms';
import type { WordContext } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

const line = (context: string, definition: string, partOfSpeech?: WordContext['partOfSpeech']): WordContext => ({
  context, definition, songId: 's1', songName: 'Song', fromSong: true, occurrence: 1, ...(partOfSpeech ? { partOfSpeech } : {}),
});

describe('German words saved with another case and the same meaning (LYR-207)', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {}, ignoredWords: [], knownLists: {}, knownBatches: [] }));

  it('saves a line-opening Er into the saved er instead of a second word', async () => {
    await useStore.getState().addOrUpdateWord('er', 'German', 'eːɐ̯', [line('Da er nämlich genau wusste', 'he')], 'Seen');
    await useStore.getState().addOrUpdateWord('Er', 'German', 'eːɐ̯', [line('Er kam nach Hause', 'he')], 'Seen');
    const { words } = useStore.getState();
    expect(words).toHaveLength(1);
    expect(words[0].word).toBe('er');
    expect(words[0].forms).toEqual(['Er']);
    expect(words[0].contexts.map((c) => c.context)).toEqual(['Da er nämlich genau wusste', 'Er kam nach Hause']);
    // Tapping Er again finds the saved er
    expect(findSavedWord(words, 'Er', 'German')?.id).toBe(words[0].id);
  });

  it('makes a saved non-noun Er lowercase when er is saved with the same meaning', async () => {
    await useStore.getState().addOrUpdateWord('Er', 'German', '', [line('Er kam nach Hause', 'he', 'pronoun')], 'Seen');
    await useStore.getState().addOrUpdateWord('er', 'German', '', [line('Da er nämlich genau wusste', 'he', 'pronoun')], 'Seen');
    const { words } = useStore.getState();
    expect(words).toHaveLength(1);
    expect(words[0].word).toBe('er');
    expect(words[0].forms).toEqual(['Er']);
    expect(findSavedWord(words, 'er', 'German')?.id).toBe(words[0].id);
  });

  it('keeps the level of the saved word and counts no new save', async () => {
    await useStore.getState().addOrUpdateWord('er', 'German', '', [line('Da er nämlich genau wusste', 'he')], 'Recalled');
    const before = useStore.getState().words[0].masteryLevel;
    useStore.setState({ activity: {} });
    await useStore.getState().addOrUpdateWord('Er', 'German', '', [line('Er kam nach Hause', 'he')], 'Seen');
    expect(useStore.getState().words[0].masteryLevel).toBe(before);
    expect(JSON.stringify(useStore.getState().activity)).not.toContain('"saved"');
  });

  it('does not add the same line twice', async () => {
    await useStore.getState().addOrUpdateWord('er', 'German', '', [line('Da er nämlich genau wusste', 'he')], 'Seen');
    await useStore.getState().addOrUpdateWord('Er', 'German', '', [line('Da er nämlich genau wusste', 'he')], 'Seen');
    expect(useStore.getState().words[0].contexts).toHaveLength(1);
  });

  it('keeps nouns and words with another meaning apart (LYR-10)', async () => {
    await useStore.getState().addOrUpdateWord('leben', 'German', '', [line('Wir leben hier', 'to live', 'verb')], 'Seen');
    await useStore.getState().addOrUpdateWord('Leben', 'German', '', [line('Das Leben ist schön', 'life', 'noun')], 'Seen');
    await useStore.getState().addOrUpdateWord('sie', 'German', '', [line('Was sie muss', 'she')], 'Seen');
    await useStore.getState().addOrUpdateWord('Sie', 'German', '', [line('Kommen Sie mit', 'you')], 'Seen');
    expect(useStore.getState().words.map((w) => w.word)).toEqual(['leben', 'Leben', 'sie', 'Sie']);
  });

  it('keeps a noun capitalized when the same meaning comes in lowercase', async () => {
    await useStore.getState().addOrUpdateWord('Haus', 'German', '', [line('Das Haus', 'house', 'noun')], 'Seen');
    await useStore.getState().addOrUpdateWord('haus', 'German', '', [line('mein haus', 'house')], 'Seen');
    const { words } = useStore.getState();
    expect(words).toHaveLength(1);
    expect(words[0].word).toBe('Haus');
    expect(words[0].forms).toEqual(['haus']);
  });

  it('needs a meaning, and German, to find a twin', () => {
    const words = [{ id: 'a', word: 'er', language: 'German', pronunciation: '', contexts: [line('x', 'he')], lastLookedUp: 0 } as any];
    expect(findCaseTwin(words, 'Er', 'German', [{ context: 'Er kam' }])).toBeUndefined();
    expect(findCaseTwin(words, 'Er', 'German', [line('Er kam', 'He')])?.id).toBe('a');
    const french = [{ ...words[0], language: 'French' }];
    expect(findCaseTwin(french, 'Er', 'French', [line('Er kam', 'he')])).toBeUndefined();
  });

  it('saves a picked Er into the saved er when given a level', async () => {
    await useStore.getState().addOrUpdateWord('er', 'German', '', [line('Da er nämlich genau wusste', 'he')], 'Seen');
    await useStore.getState().setPickedWordsSkills([{ word: 'Er', context: line('Er kam nach Hause', 'he') }], 'German', { value: 100 });
    const { words } = useStore.getState();
    expect(words).toHaveLength(1);
    expect(words[0].forms).toEqual(['Er']);
    expect(words[0].contexts).toHaveLength(2);
  });
});

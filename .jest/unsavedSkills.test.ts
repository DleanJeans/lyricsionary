import { readFileSync } from 'fs';
import { useStore } from '../src/store/useStore';
import { skillPoints, wordScore } from '../src/utils/skills';
import { unsavedSkillEntry } from '../src/utils/unsavedSkillEntry';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

describe('Skills of a word not saved yet', () => {
  const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');

  it('starts empty, or full for a word on the known list', () => {
    expect(wordScore(unsavedSkillEntry('chat', 'French', undefined, false))).toBe(0);
    expect(wordScore(unsavedSkillEntry('chat', 'French', undefined, true))).toBe(100);
  });

  it('shows on Word Details, and setting one saves the word first as Save word does', () => {
    expect(screen).toContain('{skillsEntry && (');
    expect(screen).toContain('if (!existingWord) await handleSave();');
  });

  it('sets the picked skill on the word just saved with its line and meaning', async () => {
    useStore.setState({ words: [], activity: {}, knownLists: {} });
    const context = { context: 'Le chat dort', definition: 'cat', occurrence: 1 };
    await useStore.getState().addOrUpdateWord('chat', 'French', undefined, [context], 'Seen');
    await useStore.getState().setWordSkill(useStore.getState().words[0].id, 'meaning', 50);
    const entry = useStore.getState().words[0];
    expect(skillPoints(entry, 'meaning')).toBe(50);
    expect(entry.contexts[0]).toMatchObject({ context: 'Le chat dort', definition: 'cat' });
  });
});

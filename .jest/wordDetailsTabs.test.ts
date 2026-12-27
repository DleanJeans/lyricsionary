import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isWordTab, WORD_TAB_KEY, WORD_TABS } from '../src/utils/panelTabs';
import { saveSnapshotKey, snapshotChanges, type SaveFormState } from '../src/utils/saveSnapshot';
import { KEY_PREFIX, SYNCED_KEYS } from '../src/services/sync/records';
import { useWordTab } from '../src/store/useWordTab';
import { flushWrites } from '../src/services/storageWrites';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const screen = read('src/screens/WordLookupScreen.tsx');

// LYR-332: Word Details in Word | Meanings | Skills instead of one long scroll
describe('Word Details tabs', () => {
  // Each pane takes its place in the row from useTabSlide (LYR-544)
  const pane = (tab: string) => screen.slice(screen.indexOf(`{...tabSlide.pane(${WORD_TABS.findIndex((t) => t.key === tab)})}>`)).split('</TabPane>')[0];

  it('are Word, Meanings and Skills, in that order', () => {
    expect(WORD_TABS.map((t) => t.label)).toEqual(['Word', 'Meanings', 'Skills']);
  });

  it.each([
    ['word', ['<LanguageSelect', '<IpaBoxes', '<PronunciationAudio', 'accessibilityLabel="Note"', '<PendingBaseForm', '<WordForms']],
    ['meanings', ['<WordTransformButtons', 'Lowercase “', '<WordMeanings', '<WordSenseList', '<UnsavedContextCards', 'Add context']],
    ['skills', ['<WordSkills', '<WordFacts', '<AnswerHistory']],
  ])('%s has its parts, and no other tab does', (tab, parts) => {
    for (const part of parts) {
      expect(pane(tab)).toContain(part);
      for (const other of WORD_TABS) if (other.key !== tab) expect(pane(other.key)).not.toContain(part);
    }
  });

  it('Word ends with the note, below the forms', () => {
    expect(pane('word').indexOf('<WordForms')).toBeLessThan(pane('word').indexOf('accessibilityLabel="Note"'));
  });

  it('offers Lowercase under Also look up (LYR-387)', () => {
    const meanings = pane('meanings');
    expect(meanings.indexOf('Lowercase “')).toBeGreaterThan(meanings.indexOf('<WordTransformButtons'));
    expect(meanings.indexOf('Lowercase “')).toBeLessThan(meanings.indexOf('<WordMeanings'));
  });

  it('go under the browser sheet when it is up, and Save stays under every tab', () => {
    const sheet = screen.slice(screen.indexOf('<PullUpSheet'), screen.indexOf('</PullUpSheet>'));
    expect(sheet.indexOf('WORD_TABS.map')).toBeGreaterThan(0);
    expect(sheet).not.toContain('styles.saveBar');
  });

  it('keep the word, its IPA and a play button above them', () => {
    expect(screen.indexOf('<WordDetailsLine')).toBeLessThan(screen.indexOf('<PullUpSheet'));
    expect(read('src/components/WordDetailsLine.tsx')).toContain('iconOnly');
  });

  it('a meaning taken from Wiktionary shows on Meanings', () => {
    const take = screen.slice(screen.indexOf('const takeWiktionaryDefinition'), screen.indexOf('const removeWordSense'));
    expect(take).toContain("setTab('meanings')");
  });

  it('place the looked-up context card only while Meanings shows', () => {
    expect(screen).toContain("startLine, opens, tab === 'meanings')");
    expect(read('src/hooks/useCardAnchor.ts')).toContain('if (!visible || !held');
  });
});

describe('the tab used last', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useWordTab.setState({ tab: undefined });
  });

  it('is Meanings the first time', async () => {
    await useWordTab.getState().load();
    expect(useWordTab.getState().tab).toBe('meanings');
  });

  it('opens again after a restart', async () => {
    useWordTab.getState().set('skills');
    await flushWrites();
    useWordTab.setState({ tab: undefined });
    await useWordTab.getState().load();
    expect(useWordTab.getState().tab).toBe('skills');
  });

  it('falls back to Meanings for a saved value that is no tab', async () => {
    for (const bad of ['"notes"', '{oops']) {
      await AsyncStorage.setItem(WORD_TAB_KEY, bad);
      useWordTab.setState({ tab: undefined });
      await useWordTab.getState().load();
      expect(useWordTab.getState().tab).toBe('meanings');
    }
    expect(isWordTab('word')).toBe(true);
    expect(isWordTab('notes')).toBe(false);
  });

  it("is this device's own, not synced", () => {
    expect(SYNCED_KEYS.map((k) => KEY_PREFIX + k)).not.toContain(WORD_TAB_KEY);
  });
});

describe('the dot of unsaved edits', () => {
  const form: SaveFormState = { language: 'French', pronunciation: '/a/', pronunciationPT: '', note: '', senses: [{ context: 'Le chat dort', definition: 'cat' }] };
  const saved = saveSnapshotKey(form);
  const changes = (next: Partial<SaveFormState>) => snapshotChanges(saveSnapshotKey({ ...form, ...next }), saved);

  it('is on the tab whose fields changed', () => {
    expect(changes({})).toEqual({ word: false, meanings: false });
    expect(changes({ note: 'le chat' })).toEqual({ word: true, meanings: false });
    expect(changes({ pronunciation: '/b/' })).toEqual({ word: true, meanings: false });
    expect(changes({ senses: [{ context: 'Le chat dort', definition: 'tomcat' }] })).toEqual({ word: false, meanings: true });
    expect(changes({ language: 'Italian', senses: [] })).toEqual({ word: true, meanings: true });
  });

  it('is off for a word not saved yet, whose Save word is always on', () => {
    expect(screen).toContain('if (!displayWord || isNewWord) return none;');
  });

  it('is said to screen readers', () => {
    expect(read('src/components/TabSwitch.tsx')).toContain("o.dot ? ', unsaved edits' : ''");
  });
});

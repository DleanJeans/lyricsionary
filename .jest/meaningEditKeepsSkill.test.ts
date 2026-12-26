import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../src/store/useStore';
import { keptMeaning } from '../src/utils/keptMeaning';
import { formMeaningBars } from '../src/utils/meaningBars';
import { sensePoints, setSpeakingOff, skillPoints, type SkillWord } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined), removeItem: vi.fn(async () => undefined), multiGet: vi.fn(async () => []), multiSet: vi.fn(async () => undefined) },
}));

// Changing a word's only meaning keeps the Meaning earned on it, e.g. by guessing it on its card
const line = 'You have to maintain it';
const context = (definition: string) => ({ context: line, definition });
const full = { carry: { easy: 2, hard: 2 } };
const saved = () => useStore.getState().words[0];
const meaningOf = (definition: string) => (saved().senses ? sensePoints(saved(), definition) : skillPoints(saved(), 'meaning'));

beforeEach(async () => {
  setSpeakingOff([]);
  useStore.setState({ words: [], knownLists: {} });
  await useStore.getState().addOrUpdateWord('maintain', 'English', '', [context('keep')]);
});

describe("editing a word's only meaning", () => {
  it('keeps a guessed Meaning when the word is saved with the new one', async () => {
    await useStore.getState().guessMeaning(saved().id, 100, 'keep');
    await useStore.getState().addOrUpdateWord('maintain', 'English', '', [context('maintain')]);
    expect(meaningOf('maintain')).toBe(100);
  });

  it('keeps it on a word that had several meanings before', async () => {
    useStore.setState({ words: [{ ...saved(), senses: { keep: full } }] });
    await useStore.getState().addOrUpdateWord('maintain', 'English', '', [context('maintain')]);
    expect(Object.keys(saved().senses!)).toEqual(['maintain']);
    expect(meaningOf('maintain')).toBe(100);
  });

  it('takes the current progress over what an old meaning left under the new name', async () => {
    useStore.setState({ words: [{ ...saved(), senses: { keep: full, maintain: {} } }] });
    await useStore.getState().addOrUpdateWord('maintain', 'English', '', [context('maintain')]);
    expect(meaningOf('maintain')).toBe(100);
  });

  it("shows it on the new meaning's bar before saving, with no id so a tap saves first", () => {
    const word = { id: 'a', language: 'English', contexts: [context('keep')], senses: { keep: full } } as SkillWord & { id: string };
    expect(formMeaningBars([word], () => [context('keeps')]).keeps).toEqual({ points: 100 });
  });

  // LYR-450: a line translated another way keeps the learned meaning and adds the new one at 50%
  it('keeps the old meaning at its score and adds the new one at 50%', async () => {
    await useStore.getState().guessMeaning(saved().id, 100, 'keep');
    const changed = keptMeaning(saved(), [context('maintain')])!;
    await useStore.getState().addOrUpdateWord('maintain', 'English', '', [context('maintain'), changed.kept]);
    await useStore.getState().updateWordEntry(saved().id, { senses: changed.senses });
    expect(saved().contexts.map((c) => [c.context, c.definition])).toEqual([[line, 'maintain'], ['', 'keep']]);
    expect([meaningOf('keep'), meaningOf('maintain')]).toEqual([100, 50]);
  });

  it('previews the new meaning at 50% before saving', () => {
    const word = { id: 'a', language: 'English', contexts: [context('keep')], senses: { keep: full } } as SkillWord & { id: string };
    expect(formMeaningBars([word], () => [context('maintain')]).maintain).toEqual({ points: 50 });
  });

  it('keeps the old score when its ticks would count for more without the line', () => {
    const word = { language: 'English', contexts: [context('keep')], quizTypes: { meaning: { correct: true, at: 1 } } };
    const before = skillPoints(word, 'meaning')!;
    const changed = keptMeaning(word, [context('maintain')])!;
    expect(sensePoints({ ...word, contexts: [context('maintain'), changed.kept], senses: changed.senses }, 'keep')).toBe(before);
  });

  it('only renames for a typo, added synonyms, or a meaning with nothing learned', () => {
    const word = { language: 'English', contexts: [context('mantain')], skillCarry: { meaning: full.carry } };
    expect(keptMeaning(word, [context('maintain')])).toBeUndefined();
    expect(keptMeaning({ ...word, contexts: [context('keep')] }, [context('keep, hold on to')])).toBeUndefined();
    expect(keptMeaning({ language: 'English', contexts: [context('keep')] }, [context('maintain')])).toBeUndefined();
  });
});

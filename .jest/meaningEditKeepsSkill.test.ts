import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../src/store/useStore';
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
  it('keeps a guessed Meaning when Word Details saves the new one', async () => {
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
    expect(formMeaningBars([word], () => [context('maintain')]).maintain).toEqual({ points: 100 });
  });
});

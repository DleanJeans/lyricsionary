import { readFileSync } from 'fs';
import { join } from 'path';
import type { WordEntry } from '../src/types';
import { useStore } from '../src/store/useStore';
import { guessMatches, guessSense, matchedMeaning, meaningPrefill, takesGuessedMeaning, withoutTones } from '../src/utils/meaningGuess';
import { guessedPoints, wordScore } from '../src/utils/skills';
import { meaningKey } from '../src/utils/wordMeanings';
import { selectionChangedLines, type LineSelection } from '../src/utils/lineLookups';
import { readRowSig } from '../src/utils/books/readRows';

const word = (contexts: WordEntry['contexts']): WordEntry =>
  ({ id: 'w1', word: 'pécheur', language: 'French', contexts, createdAt: 1, updatedAt: 1 }) as unknown as WordEntry;
const context = (definition: string, line = 'esprit pécheur') => ({ context: line, definition });

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

describe('guessing a new word meaning (LYR-335)', () => {
  it('takes any meaning, ignoring case, accents, "to" and articles', () => {
    const meanings = ['sinner; wrongdoer', 'to sin (against God)'];
    for (const typed of ['Sinner', 'a sinner', 'wrongdoer', 'sin', 'sinners']) expect(guessMatches(typed, meanings)).toBe(true);
    for (const typed of ['fisher', 'sinn', '', 'God']) expect(guessMatches(typed, meanings)).toBe(false);
  });

  it('takes another form of the meaning (LYR-354)', () => {
    const takes = (typed: string, meaning: string) => guessMatches(typed, [meaning]);
    expect(takes('permeate', 'permeates')).toBe(true);
    for (const [typed, meaning] of [['carry', 'carried'], ['run', 'running'], ['make', 'making'], ['give', 'gave'], ['gave', 'gives'], ['give up', 'gives up'], ['worry', 'worries'], ['go', 'goes'], ['permeated', 'permeates']]) {
      expect([typed, meaning, takes(typed, meaning)]).toEqual([typed, meaning, true]);
    }
    for (const [typed, meaning] of [['permit', 'permeates'], ['sing', 'singe'], ['hi', 'his'], ['fee', 'feed'], ['rat', 'rated'], ['give in', 'gives up'], ['the', 'these']]) {
      expect([typed, meaning, takes(typed, meaning)]).toEqual([typed, meaning, false]);
    }
  });

  it('counts a hyphen, a space or nothing between words as one spelling (LYR-546)', () => {
    for (const [typed, meaning] of [['well-being', 'wellbeing'], ['wellbeing', 'well-being'], ['well being', 'wellbeing'], ['wellbeing', 'well being'], ['well-beings', 'wellbeing'], ['todo', 'to-do'], ['ice-cream', 'ice cream'], ['to give-up', 'give up']]) {
      expect([typed, meaning, guessMatches(typed, [meaning])]).toEqual([typed, meaning, true]);
    }
    for (const [typed, meaning] of [['do', 'todo'], ['well', 'wellbeing'], ['being', 'well-being']]) {
      expect([typed, meaning, guessMatches(typed, [meaning])]).toEqual([typed, meaning, false]);
    }
  });

  it("asks the tapped line's meaning", () => {
    const entry = word([context('fisher', 'un pêcheur'), context('sinner')]);
    expect(guessSense(entry, 'esprit pécheur')?.answer).toBe('sinner');
    expect(guessSense(word([context('')]), 'esprit pécheur')).toBeNull();
  });

  const guess = async (points: 0 | 50 | 100, contexts = [context('sinner')]) => {
    useStore.setState({ words: [word(contexts)] });
    await useStore.getState().guessMeaning('w1', points, meaningKey('sinner'));
    return useStore.getState().words[0];
  };

  it('fills Meaning to 100% typed, 50% picked and leaves a miss at 0%', async () => {
    expect(guessedPoints(await guess(100), meaningKey('sinner'))).toBe(100);
    expect(guessedPoints(await guess(50), meaningKey('sinner'))).toBe(50);
    const missed = await guess(0);
    expect(wordScore(missed)).toBe(0);
    expect(missed.history).toHaveLength(1);
  });

  it('fills only the meaning asked about on a word with several', async () => {
    const after = await guess(100, [context('sinner'), context('fisher', 'un pêcheur')]);
    expect(guessedPoints(after, meaningKey('sinner'))).toBe(100);
    expect(guessedPoints(after, meaningKey('fisher'))).toBe(0);
  });

  it('"My answer was right" takes the miss\'s place', async () => {
    useStore.setState({ words: [word([context('sinner')])] });
    const at = await useStore.getState().guessMeaning('w1', 0, meaningKey('sinner'));
    await useStore.getState().guessMeaning('w1', 100, meaningKey('sinner'), at);
    const history = useStore.getState().words[0].history ?? [];
    expect(history).toHaveLength(1);
    expect(history[0].correct).toBe(true);
  });

  it("redraws the word's lines when its meaning is hidden or shown", () => {
    const at: LineSelection = { word: 'pécheur', lineIndex: 0, occurrence: 1, drag: null, loading: new Set() };
    const lines = ['esprit pécheur', 'rien', 'le pécheur'];
    expect([...selectionChangedLines({ ...at, hidden: 'pécheur' }, { ...at, hidden: null }, 3, (i) => [lines[i]])].sort()).toEqual([0, 2]);
    const row = { a: [0], b: [] };
    const base = { selected: null, dragRange: null, foundParagraph: null, loadingWords: new Set<string>() };
    expect(readRowSig(row, [['esprit pécheur']], { ...base, hidden: 'pécheur' })).not.toBe(readRowSig(row, [['esprit pécheur']], base));
  });
});

it('shows on Pick from 4 that a right pick gives 50% (LYR-335)', () => {
  const card = readFileSync(join(__dirname, '..', 'src/components/MeaningGuess.tsx'), 'utf8');
  expect(card).toContain('<Text style={styles.pickWas}>100%</Text> +50%');
  expect(card).toMatch(/pickWas: \{.*textDecorationLine: 'line-through'/);
  expect(card).not.toContain('Hint:');
  expect(card).not.toContain("I don't remember");
  expect(card).toContain('? 50 : 0');
});

it('lays the four picks out two to a row (LYR-335)', () => {
  const card = readFileSync(join(__dirname, '..', 'src/components/MeaningGuess.tsx'), 'utf8');
  expect(card).toContain("options: { flexDirection: 'row', flexWrap: 'wrap'");
  expect(card).toMatch(/option: \{ flexBasis: '45%', flexGrow: 1/);
});

it("doesn't ask while the meaning or the translation is in sight, in songs and books (LYR-363)", () => {
  const learn = readFileSync(join(__dirname, '..', 'src/screens/LearnScreen.tsx'), 'utf8');
  expect(learn).toContain('meaningQuizHidden(showMeaning, selectedTranslationSeen, lookedUpTap === selectedTap)');
  const read = readFileSync(join(__dirname, '..', 'src/screens/ReadScreen.tsx'), 'utf8');
  expect(read).toContain('meaningQuizHidden(showMeaning, shownPaired && !!selected && !!pairedSentence.get(selected.line), false)');
  for (const screen of [learn, read]) expect(screen).toContain('coolingDown: quizCooling || quizGivenAway');
});

describe('a right guess of another meaning (LYR-456)', () => {
  const meanings = ['to arrive', 'to manage (to do something), to succeed'];

  it('names the meaning typed', () => {
    expect(matchedMeaning('manage', meanings)).toBe('to manage');
    expect(matchedMeaning('managed', meanings)).toBe('to manage');
    expect(matchedMeaning('leave', meanings)).toBeUndefined();
  });

  it("keeps it for the line unless the line's translation has the saved meaning instead", () => {
    const line = (translation?: string) => ({ context: 'nous arrivons', definition: 'to arrive', translation }) as never;
    expect(takesGuessedMeaning(line('we manage to'), 'to manage')).toBe(true);
    expect(takesGuessedMeaning(line('we can'), 'to manage')).toBe(true);
    expect(takesGuessedMeaning(line(), 'to manage')).toBe(true);
    expect(takesGuessedMeaning(line('we arrive'), 'to manage')).toBe(false);
  });

  it("asks about the tapped line's own saved context", () => {
    const entry = word([context('to arrive', 'nous arrivons')]);
    expect(guessSense(entry, 'nous arrivons')?.context).toBe(entry.contexts[0]);
    expect(guessSense(entry, 'another line')?.context).toBeUndefined();
  });
});

describe('meaningPrefill (LYR-503)', () => {
  it('starts a French word with the word itself, other languages empty', () => {
    expect(meaningPrefill({ word: 'mystère', language: 'French' })).toBe('mystere');
    expect(meaningPrefill({ word: 'Haus', language: 'German' })).toBe('');
    expect(meaningPrefill({ word: 'casa', language: '' })).toBe('');
    expect(meaningPrefill({ word: 'mystère', language: 'fr' })).toBe('mystere');
  });

  it('the box starts selected, so Backspace or typing clears it and an arrow key or tap keeps it', () => {
    const src = readFileSync(join(__dirname, '..', 'src/components/MeaningGuess.tsx'), 'utf8');
    expect(src).toContain('useState(() => meaningPrefill(entry))');
    // Backspace deletes a letter; the box's button clears it. The word arrives without accents, with no button for that (LYR-537)
    expect(src).not.toContain('selectTextOnFocus');
    expect(src).toContain('inputRef.current?.setSelection(typed.length, typed.length)');
    expect(src).toContain('accessibilityLabel="Clear"');
    expect(src).not.toContain('Remove tones');
  });
});

describe('withoutTones (LYR-537)', () => {
  it('drops accents and tones only', () => {
    expect(withoutTones('aliénée')).toBe('alienee');
    expect(withoutTones('Đỏ rực')).toBe('Do ruc');
    expect(withoutTones('plain, 한')).toBe('plain, 한');
  });
});

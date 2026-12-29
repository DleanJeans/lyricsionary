import type { WordEntry } from '../src/types';
import { buildLyricQuiz, buildMeaningQuiz } from '../src/utils/wordQuiz';

let nextId = 0;
const word = (text: string, definition: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id: String(++nextId),
  word: text,
  language: 'pt',
  pronunciation: '',
  contexts: [{ context: '', definition, songId: 's1' }],
  lastLookedUp: 0,
  ...extra,
});

const minha = word('minha', 'my');
const meu = word('meu', 'my');
const uma = word('uma', 'a');
const um = word('um', 'a; one');
const nossa = word('nossa', 'our');
const casa = word('casa', 'house');
const gato = word('gato', 'cat');
const porta = word('porta', 'door');
const all = [minha, meu, uma, um, nossa, casa, gato, porta];

const often = (check: () => void) => {
  for (let i = 0; i < 30; i++) check();
};

describe('a wrong option never means the same as the answer (LYR-624)', () => {
  it('Pick the word: meu is no wrong option for minha "my"', () => {
    often(() => expect(buildLyricQuiz({ entry: minha, answer: 'my', byMeaning: true }, all)!.options).not.toContain('meu'));
    often(() => expect(buildLyricQuiz({ entry: uma, answer: 'a', byMeaning: true }, all)!.options).not.toContain('um'));
  });

  it('counts mine as my, with or without a note in brackets', () => {
    for (const definition of ['mine', 'my (masculine)', 'mine; of me', 'my or mine']) {
      const other = word('meu', definition);
      often(() => expect(buildLyricQuiz({ entry: minha, answer: 'my', byMeaning: true }, [minha, other, casa, gato, porta])!.options).not.toContain('meu'));
    }
  });

  it('in a gap quiz, asked with or without a meaning', () => {
    often(() => {
      expect(buildLyricQuiz({ entry: minha, answer: 'my' }, all)!.options).not.toContain('meu');
      expect(buildLyricQuiz({ entry: minha, answer: 'minha' }, all)!.options).not.toContain('meu');
    });
  });

  it("goes by the word's other meanings too, in a gap quiz", () => {
    const banco = word('banco', 'bank', { definitions: [{ text: 'bench' }] });
    const assento = word('assento', 'bench');
    often(() => expect(buildLyricQuiz({ entry: banco, answer: 'bank' }, [banco, assento, casa, gato, porta])!.options).not.toContain('assento'));
  });

  it('Pick the meaning: "mine" is no wrong option for "my"', () => {
    const teu = word('teu', 'mine');
    often(() => expect(buildMeaningQuiz({ entry: minha, answer: 'my' }, [minha, teu, casa, gato, porta])!.options).not.toContain('mine'));
  });

  it('leaves out other forms of the same word', () => {
    const ser = word('ser', 'to be');
    const era = word('era', 'was', { baseId: ser.id });
    const sou = word('sou', 'I am', { baseId: ser.id });
    const words = [ser, era, sou, casa, gato, porta];
    often(() => {
      expect(buildLyricQuiz({ entry: era, answer: 'was', byMeaning: true }, words)!.options).not.toEqual(expect.arrayContaining(['ser']));
      expect(buildLyricQuiz({ entry: era, answer: 'was', byMeaning: true }, words)!.options).not.toContain('sou');
      expect(buildLyricQuiz({ entry: ser, answer: 'to be', byMeaning: true }, words)!.options).not.toContain('era');
    });
  });

  it('still offers words that mean something else', () => {
    const { options } = buildLyricQuiz({ entry: minha, answer: 'my', byMeaning: true }, all)!;
    expect(options).toHaveLength(4);
    expect(options).toContain('minha');
  });
});

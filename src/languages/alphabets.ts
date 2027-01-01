// The alphabet courses, and what tells one from another
import { romanizeLine } from '../utils/romanize';
import { compose, isSyllable, jamoOf, jamoOfKey, keystrokes, KOREAN_KEYS, KOREAN_SHIFT, partsOf, syllable } from './hangul';
import { KOREAN_LESSONS, KOREAN_LETTERS, koreanSyllable } from './koreanAlphabet';
import { dictionarySpelling, RUSSIAN_KEYS, RUSSIAN_LESSONS, RUSSIAN_LETTERS, russianSyllable, type Letter } from './russianAlphabet';

export type AlphabetId = 'russian' | 'korean';

export interface Alphabet {
  id: AlphabetId;
  language: 'Russian' | 'Korean';
  /** The voice's and the flag's language code */
  code: 'ru' | 'ko';
  /** On the Review row's ring, and in the word list's legend */
  mark: string;
  sample: string;
  letters: Record<string, Letter>;
  lessons: { title: string; letters: string }[];
  /** All letters, in the lessons' order */
  all: string[];
  /** The letters a word is written with */
  lettersOf: (word: string) => string[];
  /** Letters stack into syllable blocks: a page shows how, and a block is typed with several keys */
  blocks: boolean;
  /** The shortest common word the count of readable ones has */
  shortest: number;
  /** A word that can be practised and typed */
  suits: (word: string) => boolean;
  /** What splits a line into words */
  between: RegExp;
  /** What the voice says for a letter: a letter alone is read as its name */
  say: (letter: string) => string;
  /** A word in Latin letters */
  latin: (word: string) => string;
  /** Wrong readings of a word, from letters a learner mixes up */
  misread: (word: string) => string[];
  /** The spelling a dictionary has a word under */
  spelling: (word: string) => string;
  upperAndLower: (letter: string) => string;
  /** The on-screen keyboard, what Shift changes, and how presses spell a word */
  keys: string[];
  shift?: Record<string, string>;
  typed: (keys: readonly string[]) => string;
  keysFor: (word: string) => string[];
  /** The letter a computer keyboard's press types */
  keyFrom: (e: { key: string; code: string; shiftKey: boolean }) => string | undefined;
}

const inOrder = (lessons: { letters: string }[]) => lessons.flatMap((l) => [...l.letters]);

const russianLatin = (word: string) => [...word].map((c) => (c === 'ь' || c === 'ъ' ? '' : (RUSSIAN_LETTERS[c]?.latin ?? c))).join('');

/** How a Latin reader misreads a look-alike */
const LOOKS: Record<string, string> = { в: 'b', р: 'p', с: 'c', н: 'h', у: 'y', х: 'x', и: 'n', п: 'n', з: '3', я: 'r' };

function russianMisread(word: string): string[] {
  const letters = [...word];
  const swap = (at: number, to: string) => letters.map((c, i) => (i === at ? to : russianLatin(c))).join('');
  return [
    ...letters.flatMap((c, i) => (LOOKS[c] ? [swap(i, LOOKS[c])] : [])),
    ...letters.flatMap((c, i) => [...(RUSSIAN_LETTERS[c]?.near ?? '')].map((near) => swap(i, russianLatin(near)))),
  ];
}

export const RUSSIAN: Alphabet = {
  id: 'russian',
  language: 'Russian',
  code: 'ru',
  mark: 'Я',
  sample: 'а',
  letters: RUSSIAN_LETTERS,
  lessons: RUSSIAN_LESSONS,
  all: inOrder(RUSSIAN_LESSONS),
  lettersOf: (word) => [...word],
  blocks: false,
  shortest: 2,
  suits: (word) => word.length > 2 && word.length <= 8 && /^[а-яё]+$/.test(word),
  between: /[^а-яё]+/,
  say: russianSyllable,
  latin: russianLatin,
  misread: russianMisread,
  spelling: dictionarySpelling,
  upperAndLower: (letter) => ('ъыь'.includes(letter) ? letter : `${letter.toUpperCase()} ${letter}`),
  keys: RUSSIAN_KEYS,
  typed: (keys) => keys.join(''),
  keysFor: (word) => [...word],
  keyFrom: (e) => (/^[а-яё]$/i.test(e.key) ? e.key.toLowerCase() : undefined),
};

const koreanLatin = (word: string) => romanizeLine(word) ?? word;

/** The word with one letter of one block swapped for one it's mixed up with */
function koreanMisread(word: string): string[] {
  const blocks = [...word];
  return blocks.flatMap((block, at) => {
    if (!isSyllable(block)) return [];
    const [first, vowel, last] = partsOf(block);
    const read = (changed: string) => koreanLatin(blocks.map((b, i) => (i === at ? changed : b)).join(''));
    const near = (c: string) => [...(KOREAN_LETTERS[c]?.near ?? '')];
    return [
      ...near(vowel).map((v) => read(syllable(first, v, last))),
      // Only consonants that can start a block
      ...near(first).map((c) => read(syllable(c, vowel, last))),
    ];
  });
}

export const KOREAN: Alphabet = {
  id: 'korean',
  language: 'Korean',
  code: 'ko',
  mark: '한',
  sample: '가',
  letters: KOREAN_LETTERS,
  lessons: KOREAN_LESSONS,
  all: inOrder(KOREAN_LESSONS),
  lettersOf: jamoOf,
  blocks: true,
  shortest: 1,
  suits: (word) => /^[가-힣]{2,4}$/.test(word),
  between: /[^가-힣]+/,
  say: koreanSyllable,
  latin: koreanLatin,
  misread: koreanMisread,
  spelling: (word) => word,
  upperAndLower: (letter) => letter,
  keys: KOREAN_KEYS,
  shift: KOREAN_SHIFT,
  typed: compose,
  keysFor: keystrokes,
  keyFrom: (e) => jamoOfKey(e.code, e.shiftKey),
};

export const ALPHABETS: Alphabet[] = [RUSSIAN, KOREAN];

const BY_LETTER = new Map(ALPHABETS.flatMap((a) => a.all.map((letter) => [letter, a] as const)));

/** The course a letter belongs to */
export const alphabetOf = (letter: string): Alphabet => BY_LETTER.get(letter) ?? RUSSIAN;

/** The course whose letters a word is written with */
export const alphabetOfWord = (word: string): Alphabet => (/[가-힣]/.test(word) ? KOREAN : RUSSIAN);

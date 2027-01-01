// Hangul letters (jamo) and the syllable blocks they make: a first consonant, a vowel and, at the bottom,
// none, one or two consonants

const FIRSTS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const LASTS = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** Vowels the keyboard has no key for, typed as two */
const PAIRS: Record<string, string> = { ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ' };
const JOINED = Object.fromEntries(Object.entries(PAIRS).map(([vowel, keys]) => [keys, vowel]));

export const isSyllable = (char: string) => char >= '가' && char <= '힣';

/** The block of a first consonant, a vowel and what's at the bottom */
export const syllable = (first: string, vowel: string, last = ''): string =>
  String.fromCharCode(0xac00 + FIRSTS.indexOf(first) * 588 + VOWELS.indexOf(vowel) * 28 + LASTS.indexOf(last));

/** A block's first consonant, vowel and bottom consonants */
export function partsOf(block: string): [string, string, string] {
  const index = block.charCodeAt(0) - 0xac00;
  return [FIRSTS[Math.floor(index / 588)], VOWELS[Math.floor((index % 588) / 28)], LASTS[index % 28]];
}

/** The letters of a word, block by block, e.g. 한 is ㅎ ㅏ ㄴ */
export const jamoOf = (word: string): string[] =>
  [...word].flatMap((char) => {
    if (!isSyllable(char)) return [char];
    const [first, vowel, last] = partsOf(char);
    return [first, vowel, ...last];
  });

/** The keys that type a word on the standard Korean keyboard */
export const keystrokes = (word: string): string[] => jamoOf(word).flatMap((c) => [...(PAIRS[c] ?? c)]);

interface Block {
  first?: string;
  vowel?: string;
  last?: string;
}

/** What the keys pressed so far spell, put into blocks as a Korean keyboard does */
export function compose(keys: readonly string[]): string {
  const blocks: Block[] = [];
  for (const key of keys) {
    const at = blocks[blocks.length - 1];
    if (VOWELS.includes(key)) {
      if (at?.first && !at.vowel) at.vowel = key;
      else if (at?.vowel && !at.last && JOINED[at.vowel + key]) at.vowel = JOINED[at.vowel + key];
      else if (at?.last) {
        // The bottom consonant turns out to start the next block, e.g. 안 + ㅏ is 아나
        const first = at.last.slice(-1);
        at.last = at.last.slice(0, -1);
        blocks.push({ first, vowel: key });
      } else blocks.push({ vowel: key });
    } else if (at?.first && at.vowel && LASTS.includes((at.last ?? '') + key)) at.last = (at.last ?? '') + key;
    else blocks.push({ first: key });
  }
  return blocks.map(({ first, vowel, last }) => (first && vowel ? syllable(first, vowel, last) : (first ?? vowel))).join('');
}

/** The standard (2-set) keyboard's rows, and what Shift turns some keys into */
export const KOREAN_KEYS = ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'];
export const KOREAN_SHIFT: Record<string, string> = { ㅂ: 'ㅃ', ㅈ: 'ㅉ', ㄷ: 'ㄸ', ㄱ: 'ㄲ', ㅅ: 'ㅆ', ㅐ: 'ㅒ', ㅔ: 'ㅖ' };

const QWERTY = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
/** The letter a computer's key types on the Korean keyboard, whatever layout it's set to */
export function jamoOfKey(code: string, shift: boolean): string | undefined {
  const char = code.replace(/^Key/, '');
  const row = code.startsWith('Key') ? QWERTY.findIndex((r) => r.includes(char)) : -1;
  if (row < 0) return undefined;
  const key = KOREAN_KEYS[row][QWERTY[row].indexOf(char)];
  return (shift && KOREAN_SHIFT[key]) || key;
}

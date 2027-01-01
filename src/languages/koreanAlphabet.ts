// The Korean alphabet course (LYR-661): Hangul's 40 letters, its lessons and sounds
import { syllable } from './hangul';
import type { Letter } from './russianAlphabet';

const L = (latin: string, ipa: string, like: string, word: string, meaning: string, near: string, more: Partial<Letter> = {}): Letter => ({ latin, ipa, like, word, meaning, near, ...more });
const bottom = (last: string, sound = `a short ${last}`): Partial<Letter> => ({ last, note: `At the bottom of a block it sounds like ${sound}.` });

export const KOREAN_LETTERS: Record<string, Letter> = {
  ㅇ: L('ng', '', 'silent at the start', '아이', 'child', 'ㅁㅎㄴ', { says: 'silent, ng', tile: 'silent', last: 'ng', note: 'Silent at the start of a block, ng at the bottom.' }),
  ㅏ: L('a', '/a/', 'a in father', '아', 'ah', 'ㅓㅑㅗ'),
  ㅓ: L('eo', '/ʌ/', 'u in cup', '어이', 'hey', 'ㅏㅗㅕ'),
  ㅗ: L('o', '/o/', 'o in more', '오이', 'cucumber', 'ㅓㅜㅛ'),
  ㅣ: L('i', '/i/', 'i in police', '이', 'tooth', 'ㅡㅏㅔ'),
  ㄴ: L('n', '/n/', 'n in not', '나', 'I, me', 'ㄱㄷㅁ', bottom('n', 'n')),
  ㅁ: L('m', '/m/', 'm in map', '엄마', 'mom', 'ㅂㅇㄴ', bottom('m', 'm')),
  ㄱ: L('g', '/k/', 'g in go', '고기', 'meat', 'ㅋㄴㄲ', { ...bottom('k'), ipaMore: ', /ɡ/ between vowels' }),
  ㄹ: L('r', '/ɾ/', 'a tapped r', '머리', 'head', 'ㄷㄴㅌ', { says: 'r/l', last: 'l', note: 'At the bottom of a block it sounds like l.' }),
  ㅜ: L('u', '/u/', 'oo in tool', '우리', 'we', 'ㅗㅡㅠ'),
  ㄷ: L('d', '/t/', 'd in do', '다리', 'leg', 'ㅌㄹㄸ', { ...bottom('t'), ipaMore: ', /d/ between vowels' }),
  ㅂ: L('b', '/p/', 'b in bad', '바다', 'sea', 'ㅁㅍㅃ', { ...bottom('p'), ipaMore: ', /b/ between vowels' }),
  ㅅ: L('s', '/s/', 's in set', '사랑', 'love', 'ㅈㅆㅎ', { ...bottom('t'), ipaMore: ', sh before ㅣ' }),
  ㅈ: L('j', '/t͡ɕ/', 'j in jam', '자다', 'to sleep', 'ㅊㅅㅉ', bottom('t')),
  ㅎ: L('h', '/h/', 'h in hat', '하나', 'one', 'ㅊㅇㅅ', bottom('t')),
  ㅡ: L('eu', '/ɯ/', 'oo with lips spread', '그', 'that', 'ㅜㅣㅓ'),
  ㅑ: L('ya', '/ja/', 'ya in yard', '야구', 'baseball', 'ㅏㅕㅛ'),
  ㅕ: L('yeo', '/jʌ/', 'you in young', '여자', 'woman', 'ㅓㅑㅛ'),
  ㅛ: L('yo', '/jo/', 'yo in yogurt', '요리', 'cooking', 'ㅗㅠㅕ'),
  ㅠ: L('yu', '/ju/', 'u in use', '우유', 'milk', 'ㅜㅛㅑ'),
  ㅋ: L('k', '/kʰ/', 'k in kite, with a puff', '코', 'nose', 'ㄱㅌㄲ', bottom('k')),
  ㅌ: L('t', '/tʰ/', 't in top, with a puff', '타다', 'to ride', 'ㄷㅋㅍ', bottom('t')),
  ㅍ: L('p', '/pʰ/', 'p in pet, with a puff', '아프다', 'to hurt', 'ㅂㅌㅁ', bottom('p')),
  ㅊ: L('ch', '/t͡ɕʰ/', 'ch in check', '친구', 'friend', 'ㅈㅎㅅ', bottom('t')),
  ㅐ: L('ae', '/ɛ/', 'e in met', '노래', 'song', 'ㅏㅒㅣ', { note: 'Most people say ㅐ and ㅔ the same.' }),
  ㅔ: L('e', '/e/', 'e in hey, cut short', '어제', 'yesterday', 'ㅓㅖㅣ', { note: 'Most people say ㅔ and ㅐ the same.' }),
  ㅒ: L('yae', '/jɛ/', 'ye in yes', '얘기', 'story', 'ㅐㅑㅕ'),
  ㅖ: L('ye', '/je/', 'ye in yes', '예', 'yes', 'ㅔㅕㅑ'),
  ㄲ: L('kk', '/k͈/', 'a tight k, no air', '꿈', 'dream', 'ㄱㅋㄸ', bottom('k')),
  ㄸ: L('tt', '/t͈/', 'a tight t, no air', '또', 'again', 'ㄷㅌㄲ'),
  ㅃ: L('pp', '/p͈/', 'a tight p, no air', '아빠', 'dad', 'ㅂㅍㄸ'),
  ㅆ: L('ss', '/s͈/', 'a tight, sharp s', '쓰다', 'to write', 'ㅅㅉㅈ', bottom('t')),
  ㅉ: L('jj', '/t͡ɕ͈/', 'a tight j, no air', '진짜', 'really', 'ㅈㅊㅆ'),
  ㅘ: L('wa', '/wa/', 'wa in want', '사과', 'apple', 'ㅏㅗㅝ'),
  ㅝ: L('wo', '/wʌ/', 'wo in won', '뭐', 'what', 'ㅘㅓㅜ'),
  ㅟ: L('wi', '/wi/', 'wee', '귀', 'ear', 'ㅜㅣㅢ'),
  ㅚ: L('oe', '/we/', 'we in wet', '회사', 'company', 'ㅗㅟㅘ'),
  ㅢ: L('ui', '/ɰi/', 'oo and ee run together', '의자', 'chair', 'ㅡㅣㅟ'),
  ㅙ: L('wae', '/wɛ/', 'we in wet', '왜', 'why', 'ㅘㅐㅝ', { note: 'Said like ㅚ and ㅞ.' }),
  ㅞ: L('we', '/we/', 'we in wet', '웨이터', 'waiter', 'ㅝㅔㅟ', { note: 'Said like ㅚ and ㅙ.' }),
};

/** Vowels with silent ㅇ first, so there are words to read from the start */
export const KOREAN_LESSONS: { title: string; letters: string }[] = [
  { title: 'First vowels', letters: 'ㅇㅏㅓㅗㅣ' },
  { title: 'First consonants', letters: 'ㄴㅁㄱㄹㅜ' },
  { title: 'More consonants', letters: 'ㄷㅂㅅㅈㅎ' },
  { title: 'ㅡ and the y vowels', letters: 'ㅡㅑㅕㅛㅠ' },
  { title: 'With a puff of air', letters: 'ㅋㅌㅍㅊ' },
  { title: 'Spelled with two lines', letters: 'ㅐㅔㅒㅖ' },
  { title: 'Tense doubles', letters: 'ㄲㄸㅃㅆㅉ' },
  { title: 'With a w', letters: 'ㅘㅝㅟㅚㅢ' },
  { title: 'The rare ones', letters: 'ㅙㅞ' },
];

export const isKoreanVowel = (letter: string) => letter >= 'ㅏ' && letter <= 'ㅣ';

/** What the voice says for a letter, as a block: a vowel after the silent ㅇ, a consonant before ㅏ */
export function koreanSyllable(letter: string): string {
  if (isKoreanVowel(letter)) return syllable('ㅇ', letter);
  return letter === 'ㅇ' ? '앙' : syllable(letter, 'ㅏ');
}

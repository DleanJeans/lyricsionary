import { cachedText } from './cachedText';

const fold = (text: string) => text.normalize('NFC').toLowerCase();
/** A text's pieces of letters and digits, e.g. j, ai, vu of "J’ai vu" */
const pieces = cachedText((text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [], 5000);
// Scripts whose words are written apart; the others (Chinese, Thai…) run on, so a word is looked for anywhere
const spaced = cachedText((letters: string) => /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]+$/u.test(letters));

/**
 * Whether a word or phrase is in a text as a word of its own, however it's written there: j'ai in "J’ai vu",
 * baby in "B-b-baby", océan in "l'océan", give up in "Give up!", but not la in "blau" or in "là-bas". Every
 * line with the letters anywhere in it counted before, so tapping a short word (la, de, ich) drew nearly the
 * whole song or page again (LYR-515).
 */
export function textHasWord(text: string, word: string): boolean {
  const wanted = pieces(word).join('');
  if (!wanted) return false;
  const has = pieces(text);
  if (!spaced(wanted)) return has.join('').includes(wanted);
  for (let from = 0; from < has.length; from++) {
    let read = '';
    for (let i = from; i < has.length && read.length < wanted.length; i++) {
      read += has[i];
      if (read === wanted) return true;
      if (!wanted.startsWith(read)) break;
    }
  }
  return false;
}

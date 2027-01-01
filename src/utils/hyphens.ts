// A hyphen isn't required in a typed answer (LYR-659): "dis moi" and "dismoi" are dis-moi. Only a hyphen
// left out counts, not one put where the word has none.

/** The other hyphens lyrics are written with, U+2010 and the non-breaking U+2011, as the keyboard's one */
export const plainHyphens = (text: string) => text.replace(/[\u2010\u2011]/g, '-');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether `typed` is `answer`, with each of the answer's hyphens kept, typed as a space or left out */
export function matchesWithoutHyphens(typed: string, answer: string): boolean {
  if (typed === answer) return true;
  if (!answer.includes('-')) return false;
  return new RegExp(`^${answer.split('-').map(escape).join('[- ]?')}$`).test(typed);
}

/** Whether a typed answer that counts left out one of the word's hyphens, which its result then marks */
export function missedHyphen(typed: string, answer: string): boolean {
  // A hyphen before or after the word isn't part of it, as in typedForm
  const count = (text: string) => plainHyphens(text).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').split('-').length - 1;
  return count(typed) < count(answer);
}

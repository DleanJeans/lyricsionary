import type { WordEntry } from '../../types';
import { detectSongLanguages } from '../detectSongLanguages';
import { guessSongLanguage } from '../guessSongLanguage';

/** Scripts that name a language by themselves, with the other languages that share one */
const SCRIPTS: [RegExp, string, string[]][] = [
  [/\p{Script=Hangul}/u, 'Korean', []],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'Japanese', []],
  [/\p{Script=Han}/u, 'Chinese', ['Japanese']],
  [/\p{Script=Greek}/u, 'Greek', []],
  [/\p{Script=Arabic}/u, 'Arabic', ['Persian', 'Urdu']],
  [/\p{Script=Hebrew}/u, 'Hebrew', []],
  [/\p{Script=Thai}/u, 'Thai', []],
  [/\p{Script=Devanagari}/u, 'Hindi', []],
  [/\p{Script=Cyrillic}/u, 'Russian', ['Ukrainian', 'Bulgarian', 'Serbian']],
];

/** A comment is far shorter than lyrics, so it is guessed from less */
const SHORT = { minWords: 2, minShare: 0.12, minLead: 1.5 };

/** The language a short text is most likely in; `sure` is false when it had to be assumed (LYR-488) */
export function detectTextLanguage(text: string, words: WordEntry[], fallbacks: (string | undefined)[]): { language: string; sure: boolean } {
  // A script names the language only when most letters are in it: a comment may end in a few words of another
  const letters = text.match(/\p{L}/gu) ?? [];
  const share = (pattern: RegExp) => (letters.length ? letters.filter((l) => pattern.test(l)).length / letters.length : 0);
  // Japanese is mostly Han, so a fair share of kana is enough
  const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const script =
    share(kana) > 0.2 && share(/\p{Script=Han}/u) + share(kana) > 0.5
      ? SCRIPTS.find(([, language]) => language === 'Japanese')
      : SCRIPTS.find(([pattern]) => share(pattern) > 0.5);
  if (script) {
    const [, language, others] = script;
    return { language: fallbacks.find((f) => f && others.includes(f)) ?? language, sure: true };
  }
  const detected = detectSongLanguages(text, words)[0] ?? guessSongLanguage(text, SHORT);
  if (detected) return { language: detected, sure: true };
  return { language: fallbacks.find(Boolean) ?? '', sure: false };
}

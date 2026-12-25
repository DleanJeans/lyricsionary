import { isLanguage } from './index';

const FINAL_ACCENTS: Record<string, string[]> = { a: ['à'], e: ['è', 'é'], i: ['ì'], o: ['ò'], u: ['ù'] };

/**
 * The spellings an Italian word can stand for when its final accent is left out, as lyrics often do,
 * e.g. gia for già. None for other languages.
 */
export function italianAccentedSpellings(word: string, language: string): string[] {
  if (!isLanguage(language, 'Italian')) return [];
  const lower = word.toLowerCase();
  return lower.length > 1 ? (FINAL_ACCENTS[lower.slice(-1)] ?? []).map((accented) => lower.slice(0, -1) + accented) : [];
}

/** Whether a form-of definition lists the "you" present among its forms, e.g. chiami's "inflection of chiamare:" */
export function isItalianYouPresent(definition: string, language: string): boolean {
  return isLanguage(language, 'Italian') && /second-person singular present indicative/i.test(definition.replace(/<[^>]*>/g, ''));
}

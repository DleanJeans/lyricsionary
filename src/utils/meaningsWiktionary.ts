import { getLanguageNameFromCode, isSameLanguage, languageKey } from '../constants/languages';
import { currentLearnFrom, type LearnFrom, pickedLearnFrom } from './learnFrom';

/**
 * Which Wiktionary a language's meanings are read from (LYR-539): the English one, or the Vietnamese one for a
 * language learned from Vietnamese (Settings > Learning > Learn from). IPA, recordings and base forms come from
 * the English one either way.
 */

/** The languages whose words are read on Vietnamese Wiktionary, with their names there: "Tiếng Anh" is English */
const VIETNAMESE_NAMES: Record<string, string[]> = {
  English: ['Anh'], French: ['Pháp'], German: ['Đức'], Spanish: ['Tây Ban Nha'], Italian: ['Ý'], Portuguese: ['Bồ Đào Nha'],
  Russian: ['Nga'], Japanese: ['Nhật'], Korean: ['Triều Tiên', 'Hàn Quốc'], Dutch: ['Hà Lan'], Swedish: ['Thụy Điển'],
  Danish: ['Đan Mạch'], Polish: ['Ba Lan'], Czech: ['Séc'], Turkish: ['Thổ Nhĩ Kỳ'], Indonesian: ['Indonesia'], Thai: ['Thái'],
};

/** The ids a language's heading can have on Vietnamese Wiktionary, e.g. Tiếng_Anh; undefined for a language not read there */
export function vietnameseSections(language: string): string[] | undefined {
  return VIETNAMESE_NAMES[getLanguageNameFromCode(language) ?? language]?.map((name) => `Tiếng ${name}`.replace(/ /g, '_'));
}

/** Whether the language's meanings come from Vietnamese Wiktionary */
export function readsVietnamese(language: string | undefined, setting: LearnFrom = currentLearnFrom()): boolean {
  const from = pickedLearnFrom(language, setting);
  return !!from && isSameLanguage(from, 'Vietnamese') && !!vietnameseSections(language!);
}

/** The language a word's meanings are written in, for the flag before one asked alone (LYR-657) */
export const meaningLanguage = (language: string): string => (readsVietnamese(language) ? 'Vietnamese' : 'English');

const VIETNAMESE = '<vi';

/**
 * What a language's meanings are kept under, so those read in English and in Vietnamese stay apart: "english", or
 * "english<vi". Synced as a lookup's language too, which builds from before LYR-539 take for a language no word is in.
 */
export const meaningsKey = (language: string): string => languageKey(language) + (readsVietnamese(language) ? VIETNAMESE : '');

/** The language of a meaningsKey, and whether it's for Vietnamese meanings */
export const splitMeaningsKey = (key: string): { language: string; suffix: string } =>
  key.endsWith(VIETNAMESE) ? { language: key.slice(0, -VIETNAMESE.length), suffix: VIETNAMESE } : { language: key, suffix: '' };

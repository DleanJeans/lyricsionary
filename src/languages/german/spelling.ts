import { isGermanLanguage } from '.';

/**
 * A German word written with ss, or its ß spelling when it has one, e.g. heiß for heiss, so a Swiss
 * spelling without a page of its own can be looked up as the one that has. Empty for other words.
 */
export function germanEszettForms(word: string, language: string): string[] {
  if (!isGermanLanguage([language]) || !/ss/i.test(word)) return [];
  const forms = [word.replace(/ss/g, 'ß').replace(/SS/g, 'ẞ')];
  const lower = word.toLowerCase().replace(/ss/g, 'ß');
  if (!forms.includes(lower)) forms.push(lower);
  return forms.filter((f) => f !== word);
}

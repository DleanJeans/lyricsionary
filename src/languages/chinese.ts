import { fetchPageHtml, getLanguageSection, getWiktionaryLanguage, stripDefinitionHtml } from '../utils/wiktionary';

// Chinese words are looked up by their traditional spelling when a simplified one has no page of its own

/** Whether a language's words are in Wiktionary's Chinese section, e.g. Chinese, Mandarin or Cantonese */
export function isChineseLanguage(language: string): boolean {
  return getWiktionaryLanguage(language) === 'Chinese';
}

/**
 * The page a simplified Chinese entry sends readers to, from its Chinese section's box "For
 * pronunciation and definitions of 财 – see 財 (“wealth”). (This character is the simplified form of 財)".
 */
export function parseChineseSeeTarget(html: string): string | undefined {
  const section = getLanguageSection(html, 'Chinese');
  if (!section) return undefined;
  const titleOf = (anchors: string) => {
    for (const [, attributes] of anchors.matchAll(/<a\b([^>]*)>/gi)) {
      const title = attributes.match(/\btitle="([^"]+)"/)?.[1];
      if (title && !/^(Appendix|Wiktionary|Category|Special|Template):/.test(title)) {
        return stripDefinitionHtml(title).replace(/\s*\(page does not exist\)$/, '') || undefined;
      }
    }
    return undefined;
  };
  const dash = '(?:–|—|-|&#8211;|&#8212;|&ndash;|&mdash;)';
  const see = section.match(new RegExp(`definitions\\s+of\\b[\\s\\S]{0,800}?${dash}\\s*see\\b([\\s\\S]{0,800})`, 'i'));
  if (see) {
    const target = titleOf(see[1]);
    if (target) return target;
  }
  const simplified = section.match(/(?:simplified|traditional)\s+form\s+of\b([\s\S]{0,400})/i);
  return simplified ? titleOf(simplified[1]) : undefined;
}

/** The traditional page a simplified Chinese word's page points to, or undefined when it has its own entry */
export async function getChineseSeeTarget(word: string, language: string): Promise<string | undefined> {
  if (!isChineseLanguage(language)) return undefined;
  try {
    const html = await fetchPageHtml(word);
    return html ? parseChineseSeeTarget(html) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Traditional spellings to try for a Chinese word with no page, each character swapped for the
 * one its own page points to, e.g. 财富 -> 財富
 */
export async function chineseTraditionalSpellings(word: string, language: string): Promise<string[]> {
  const chars = [...word];
  if (!isChineseLanguage(language) || chars.length < 2) return [];
  const mapped = await Promise.all(chars.map(async (char) => (await getChineseSeeTarget(char, language)) ?? char));
  // Only single characters count, a character can point to several
  const spelling = mapped.every((m) => [...m].length === 1) ? mapped.join('') : '';
  return spelling && spelling !== word ? [spelling] : [];
}

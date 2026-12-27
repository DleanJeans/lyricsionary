// Reads a word's meanings off a page of Vietnamese Wiktionary (rendered HTML from the parse API), LYR-539
import { stripDefinitionHtml, type WiktionaryDefinition } from './wiktionary';

export interface VietnameseEntry {
  /** Short meanings, a list for each part of speech, in page order */
  glosses: WiktionaryDefinition[][];
  /** The meanings in full, for a word that only has long ones */
  definitions: WiktionaryDefinition[];
  /** The words it's a form of, e.g. the verb love for loved's "Quá khứ và phân từ quá khứ của love" */
  lemmas: { word: string; partOfSpeech: string }[];
}

// Headings of parts of speech, by how they start
export const PARTS: [RegExp, string][] = [
  [/^danh từ riêng/, 'Proper noun'],
  [/^danh từ/, 'Noun'],
  [/^(ngoại |nội |trợ )?động từ/, 'Verb'],
  [/^tính từ/, 'Adjective'],
  [/^(phó|trạng) từ/, 'Adverb'],
  [/^đại từ/, 'Pronoun'],
  [/^giới từ/, 'Preposition'],
  [/^liên từ/, 'Conjunction'],
  [/^(mạo từ|từ hạn định|định từ)/, 'Determiner'],
  [/^thán từ/, 'Interjection'],
  [/^số từ/, 'Numeral'],
  [/^(trợ|tiểu) từ/, 'Particle'],
  [/^cụm từ/, 'Phrase'],
];

// A word that is only a form of another, e.g. "Số nhiều của child", "Động từ chia ở ngôi thứ ba số ít của love"
const FORM_OF =
  /^(?:(?:động|tính|danh|phó) từ\s+)?(?:(?:dạng|thì|chia ở|ở)\s+)*(?:số nhiều|số ít|quá khứ|phân từ|động tính từ|danh động từ|động danh từ|hiện tại|ngôi thứ|so sánh|cấp (?:so sánh|hơn|cao nhất)|giống (?:cái|đực)|mệnh lệnh)(?:\s.*)?\scủa$/i;

// Vietnamese writes each syllable apart, so a short meaning can have more words than an English one
const MAX_GLOSS_SYLLABLES = 6;

const HEADING = /<h([1-6])\b[^>]*\bid="([^"]+)"/g;
const headingText = (id: string) => stripDefinitionHtml(id).normalize('NFC').replace(/_\d+$/, '').replace(/_/g, ' ');

/** The items of the outermost numbered lists, without the examples nested in them */
function listItems(html: string): string[] {
  const items: string[] = [];
  const lists: string[] = [];
  let item: string | undefined;
  let from = 0;
  for (const tag of html.matchAll(/<(\/?)(ol|ul|dl|li)\b[^>]*>/gi)) {
    const [whole, closing] = tag;
    const name = tag[2].toLowerCase();
    if (lists.length === 1 && item !== undefined) item += html.slice(from, tag.index);
    from = tag.index + whole.length;
    if (name !== 'li') {
      if (closing) lists.pop();
      else lists.push(name);
    } else if (lists.length === 1 && lists[0] === 'ol') {
      if (item !== undefined) items.push(item);
      item = closing ? undefined : '';
    }
    if (!lists.length) item = undefined;
  }
  return items;
}

/** The word a meaning says this one is a form of, or to see instead ("Xem Behind"): what its last link leads to */
function lemmaOf(item: string, text: string): string | undefined {
  const link = [...item.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].pop();
  const lemma = link && stripDefinitionHtml(link[1]);
  if (!lemma || !text.endsWith(lemma)) return undefined;
  const before = text.slice(0, -lemma.length).trim();
  return FORM_OF.test(before) || /^xem$/i.test(before) ? lemma : undefined;
}

// A definition starts with a capital, which a meaning above a word doesn't; a name keeps its own
const withoutCapital = (text: string) => (/^\p{Lu}\S*\s+\p{Lu}/u.test(text) || /^\p{Lu}{2}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/^[\s.…:]+|[\s.…:]+$/g, '');

/** The meanings under the first of the headings the page has, e.g. Tiếng_Anh; undefined when it has none of them */
export function parseVietnamesePage(html: string, sections: string[]): VietnameseEntry | undefined {
  const headings = [...html.matchAll(HEADING)];
  const start = headings.findIndex((h) => h[1] === '2' && sections.includes(stripDefinitionHtml(h[2]).normalize('NFC')));
  if (start < 0) return undefined;
  const entry: VietnameseEntry = { glosses: [], definitions: [], lemmas: [] };
  const seen = new Set<string>();
  for (let i = start + 1; i < headings.length && Number(headings[i][1]) > 2; i++) {
    const heading = headingText(headings[i][2]).toLowerCase();
    const partOfSpeech = PARTS.find(([name]) => name.test(heading))?.[1];
    if (!partOfSpeech) continue;
    const part = html.slice(headings[i].index, headings[i + 1]?.index).replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<table[\s\S]*?<\/table>/g, '');
    const glosses: WiktionaryDefinition[] = [];
    for (const item of listItems(part)) {
      // Without labels and explanations, e.g. "(Thông tục) Người đáng yêu"
      const text = tidy(stripDefinitionHtml(item).replace(/\([^()]*\)/g, ' '));
      if (!text) continue;
      const lemma = lemmaOf(item, text);
      if (lemma) {
        if (!entry.lemmas.some((l) => l.word === lemma)) entry.lemmas.push({ word: lemma, partOfSpeech });
        continue;
      }
      const lowered = partOfSpeech === 'Proper noun' ? text : withoutCapital(text);
      entry.definitions.push({ partOfSpeech, text: lowered });
      for (const gloss of lowered.split(/[,;]|\s\/\s/).map(tidy)) {
        if (!gloss || gloss.split(' ').length > MAX_GLOSS_SYLLABLES || seen.has(gloss)) continue;
        seen.add(gloss);
        glosses.push({ partOfSpeech, text: gloss });
      }
    }
    if (glosses.length) entry.glosses.push(glosses);
  }
  return entry;
}

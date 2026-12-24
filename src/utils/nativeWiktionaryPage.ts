// Reads IPA and the base form off a page of a language's own Wiktionary (rendered HTML from the parse API).
// Each one lays its pages out its own way, so only the ones checked against real pages are read.

interface Wiki {
  /** The level of the language's heading */
  level: number;
  /** Whether a heading id is the language's own section, e.g. "Français", or "ging_(Deutsch)" */
  language: RegExp;
  /** Part-of-speech headings of a word in its own right, e.g. Nom_commun but not Forme_de_nom_commun */
  lemmaHeading: RegExp;
  /** The words before the base form in a form's meaning, e.g. "Pluriel de" */
  formOf?: RegExp;
}

const WIKIS: Record<string, Wiki> = {
  fr: {
    level: 2,
    language: /^Français$/,
    lemmaHeading: /^(Nom_commun|Nom_propre|Adjectif|Verbe|Adverbe|Pronom|Préposition|Conjonction|Interjection|Article|Prénom|Nom_de_famille)/,
    formOf: /(pluriel|singulier|féminin|masculin|personne|participe)[\s\S]*\s(de|du verbe|d[’'])\s*$/i,
  },
  de: {
    level: 2,
    language: /_\(Deutsch\)$/,
    lemmaHeading: /^(Substantiv|Verb|Adjektiv|Adverb|Pronomen|Präposition|Konjunktion|Interjektion|Artikel)/,
  },
  es: {
    level: 2,
    language: /^Español$/,
    lemmaHeading: /^(Sustantivo|Adjetivo|Verbo|Adverbio|Pronombre|Preposición|Conjunción|Interjección|Artículo)/,
    formOf: /(plural|singular|femenino|masculino|persona|participio|gerundio|forma)[\s\S]*\sde\s*$/i,
  },
  it: {
    level: 2,
    language: /^Italiano$/,
    lemmaHeading: /^(Sostantivo|Aggettivo|Verbo|Avverbio|Pronome|Preposizione|Congiunzione|Interiezione|Articolo)(?!.*forma)/,
    formOf: /(plurale|singolare|femminile|maschile|persona|participio|gerundio)[\s\S]*\sdi\s*$/i,
  },
  pt: {
    level: 1,
    language: /^Português$/,
    lemmaHeading: /^(Substantivo|Adjetivo|Verbo|Advérbio|Pronome|Preposição|Conjunção|Interjeição|Artigo)/,
    formOf: /(plural|singular|feminino|masculino|pessoa|particípio|gerúndio)[\s\S]*\s(de|do verbo)\s*$/i,
  },
};

export const canReadNativeWiktionary = (code: string) => code in WIKIS;

const HEADING = /<h([1-6])\b[^>]*\bid="([^"]+)"/g;

function section(html: string, wiki: Wiki): string | undefined {
  const headings = [...html.matchAll(HEADING)];
  const at = headings.findIndex((h) => Number(h[1]) === wiki.level && wiki.language.test(h[2]));
  if (at < 0) return undefined;
  const next = headings.slice(at + 1).find((h) => Number(h[1]) <= wiki.level);
  return html.slice(headings[at].index, next?.index).replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, '');
}

const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

/** The section's first IPA, between slashes unless the page gives it in brackets */
export function parseNativeIpa(html: string, code: string): string | undefined {
  const wiki = WIKIS[code];
  // A French inflection table gives the other forms' IPA first, e.g. cheval's on chevaux
  const part = wiki && section(html, wiki)?.replace(/<table\b[^>]*flextable[\s\S]*?<\/table>/g, '');
  if (!part) return undefined;
  // French, German and Italian mark it up; Spanish and Portuguese only write it after "AFI"
  let ipa = part.match(/<span\b[^>]*\bclass="(?:[^"]*\s)?(?:API|ipa|IPA)(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/span>/)?.[1];
  if (ipa === undefined) {
    const after = part.split(/AFI<\/a>/)[1];
    ipa = after && plain(after.slice(0, 200)).match(/\/[^/]+\/|\[[^\]]+\]/)?.[0];
  }
  const text = ipa && plain(ipa).trim();
  if (!text) return undefined;
  if (text.startsWith('[')) return text;
  const bare = text.replace(/^[\\/]+|[\\/]+$/g, '');
  return bare ? `/${bare}/` : undefined;
}

/** The one word the page's word is a form of, when the page has nothing else for it in the language */
export function parseNativeBaseForm(html: string, code: string, word: string): string | undefined {
  const wiki = WIKIS[code];
  const part = wiki && section(html, wiki);
  if (!part || [...part.matchAll(HEADING)].some((h) => wiki.lemmaHeading.test(h[2]))) return undefined;
  const lemmas = new Set<string>();
  if (!wiki.formOf) {
    // German sends a form's readers to its base form in a box of its own
    for (const [, lemma] of part.matchAll(/class="grundformverweis[^"]*"[\s\S]*?<a\b[^>]*>([^<]+)<\/a>/g)) lemmas.add(lemma.trim());
  } else {
    // Each list item's own text, without the examples nested in it
    for (const [, , item] of part.matchAll(/<(li|dd)\b[^>]*>((?:(?!<\/?(?:li|dd|ul|ol|dl)\b)[\s\S])*)/g)) {
      // The base form is the item's last link, with only punctuation after it
      const links = [...item.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)];
      const link = links[links.length - 1];
      if (!link || !/^[\s.)\]]*$/.test(plain(item.slice(link.index + link[0].length)))) continue;
      if (wiki.formOf.test(plain(item.slice(0, link.index)))) lemmas.add(plain(link[1]).trim());
    }
  }
  const [lemma] = lemmas;
  return lemmas.size === 1 && lemma.toLowerCase() !== word.toLowerCase() ? lemma : undefined;
}

/**
 * The other spellings a French page lists under "Variantes orthographiques", e.g. maître-mot and maitre-mot on
 * maître mot's, in page order
 */
export function parseNativeVariants(html: string, code: string): string[] {
  const wiki = WIKIS[code];
  const part = code === 'fr' && section(html, wiki);
  if (!part) return [];
  const headings = [...part.matchAll(HEADING)];
  const variants = new Set<string>();
  headings.forEach((heading, i) => {
    if (!/^Variantes?(_orthographiques?)?(_\d+)?$/.test(heading[2])) return;
    const list = part.slice(heading.index, headings[i + 1]?.index);
    for (const [, item] of list.matchAll(/<li\b[^>]*>((?:(?!<\/?(?:li|ul|ol)\b)[\s\S])*)/g)) {
      // The item's first link is the spelling; a note after it may link elsewhere
      const link = item.match(/<a\b[^>]*>([\s\S]*?)<\/a>/);
      if (link) variants.add(plain(link[1]).trim());
    }
  });
  return [...variants];
}

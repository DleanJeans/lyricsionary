import { fetchPageHtml, getFormOfLemmas, getLanguageSection, getWiktionaryPronunciation, joinIpa, parseIpa } from '../../utils/wiktionary';
import { isGermanLanguage } from '.';

// Sounds that lose their voice at the end of a German word, e.g. the g of sagen in sag /zaːk/
const DEVOICED: Record<string, string> = { b: 'p', d: 't', ɡ: 'k', g: 'k', v: 'f', z: 's', ʒ: 'ʃ' };
const IPA_VOWEL = /[aeiouyøœɛɔəɐɪʊʏæɑɒʌɜɘɵɤɯ](?!\u032f)|\u0329/g;

/**
 * The IPA of a German verb form that is its infinitive without the ending, from the infinitive's IPA, e.g.
 * fang (singular imperative of fangen) /ˈfaŋən/ -> /faŋ/, sage from sagen /ˈzaːɡn̩/ -> /ˈzaːɡə/ or
 * wander from wandern /ˈvandɐn/ -> /ˈvandɐ/. Undefined for any other form, e.g. fängt or fing.
 */
export function stemIpa(word: string, lemma: string, lemmaIpa: string): string | undefined {
  const lowerWord = word.toLowerCase();
  const lowerLemma = lemma.toLowerCase();
  if (!lowerLemma.startsWith(lowerWord)) return undefined;
  const removed = lowerLemma.slice(lowerWord.length);
  const open = lemmaIpa.trim()[0];
  if (open !== '/' && open !== '[') return undefined;
  const close = open === '/' ? '/' : ']';
  let ipa = lemmaIpa.trim().slice(1, -1).trim();
  if (removed === 'en') {
    // -en is said ən, ɛn or as a syllabic n̩, ŋ̩ or m̩, as in fangen /ˈfaŋən/, [ˈfaŋŋ̩] or leben [ˈleːbm̩]
    const stripped = ipa.replace(/(?:ə|ɛ)n$|[nŋm]\u0329$/, '');
    if (stripped === ipa || !stripped) return undefined;
    ipa = stripped.replace(/[bdɡgvzʒ]$/, (c) => DEVOICED[c]);
  } else if (removed === 'n' && lowerLemma.endsWith('en')) {
    // e.g. sage from sagen
    const stripped = ipa.replace(/(?:ə|ɛ)n$|[nŋm]\u0329$/, 'ə');
    if (stripped === ipa) return undefined;
    ipa = stripped;
  } else if (removed === 'n') {
    // e.g. wander from wandern, sammel from sammeln
    if (!ipa.endsWith('n')) return undefined;
    ipa = ipa.slice(0, -1);
  } else {
    return undefined;
  }
  // One syllable left needs no stress mark, e.g. /faŋ/
  if ((ipa.match(IPA_VOWEL) ?? []).length <= 1) ipa = ipa.replace(/[ˈˌ]/g, '');
  return `${open}${ipa}${close}`;
}

/**
 * The IPA of a German word whose last -e or -en is dropped (kauf' for kaufe or kaufen), from the full
 * form's IPA, e.g. kaufe /ˈkaʊ̯fə/ or kaufen /ˈkaʊ̯fn̩/ -> /ˈkaʊ̯f/. Undefined when no such ending is found.
 */
export function elidedIpa(ipaText: string): string | undefined {
  const open = ipaText.trim()[0];
  if (open !== '/' && open !== '[') return undefined;
  const close = open === '/' ? '/' : ']';
  let ipa = ipaText.trim().slice(1, -1).trim();
  const stripped = ipa.replace(/(?:ə|ɛ)n$|[nŋm]\u0329$|ə$/, '');
  if (stripped === ipa || !stripped) return undefined;
  ipa = stripped.replace(/[bdɡgvzʒ]$/, (c) => DEVOICED[c]);
  if ((ipa.match(IPA_VOWEL) ?? []).length <= 1) ipa = ipa.replace(/[ˈˌ]/g, '');
  return `${open}${ipa}${close}`;
}

/**
 * The IPA of a German word clipped as erklär'n or geh'n, from its full form's IPA with the schwa the
 * apostrophe stands for dropped, e.g. erklären /ɛɐ̯ˈklɛːrən/ -> /ɛɐ̯ˈklɛːrn/, gehen /ˈɡeːən/ -> /ˈɡeːn/.
 * Other clipped words (kauf') drop their whole ending, see elidedIpa. Undefined when no schwa is found.
 */
export function clippedFormIpa(word: string, fullIpa: string): string | undefined {
  if (!/\p{L}['\u2018\u2019\u2032\u02BC`\u00B4][nm]$/u.test(word)) return elidedIpa(fullIpa);
  const open = fullIpa.trim()[0];
  if (open !== '/' && open !== '[') return undefined;
  const body = fullIpa.trim().slice(1, -1).trim();
  const dropped = body.replace(/ə([nm])$/, '$1');
  if (dropped === body) return undefined;
  return `${open}${dropped}${open === '/' ? '/' : ']'}`;
}

// How an ending added to a German word sounds, e.g. the -e of Signale
const ADDED_ENDINGS: Record<string, string> = { e: 'ə', en: 'ən', n: 'n', er: 'ɐ', ern: 'ɐn', es: 'əs', em: 'əm', s: 's', se: 'sə' };
// Sounds a spelling keeps voiceless only at the end of a word, voiced again before an ending's vowel,
// e.g. Tag /taːk/ -> Tage /ˈtaːɡə/
const REVOICED: Record<string, [letters: RegExp, voiced: string]> = {
  p: [/b$/, 'b'],
  t: [/d$/, 'd'],
  k: [/g$/, 'ɡ'],
  f: [/[vw]$/, 'v'],
  s: [/[^s]s$/, 'z'],
  ç: [/ig$/, 'ɡ'],
};

/**
 * The IPA of a German form that is its base word plus an ending, from the base word's IPA, e.g. Signale
 * (plural of Signal) /zɪˈɡnaːl/ -> /zɪˈɡnaːlə/, Tage from Tag /taːk/ -> /ˈtaːɡə/ or schönen from schön.
 * Undefined for any other form, e.g. Häuser.
 */
export function endingIpa(word: string, lemma: string, lemmaIpa: string): string | undefined {
  const lowerWord = word.toLowerCase();
  const lowerLemma = lemma.toLowerCase();
  if (!lowerWord.startsWith(lowerLemma) || lowerWord === lowerLemma) return undefined;
  let added = lowerWord.slice(lowerLemma.length);
  // A doubled last letter says nothing new, e.g. Freundinnen's n or Busse's s
  const doubled = added.length > 1 && added[0] === lowerLemma.slice(-1) && !!ADDED_ENDINGS[added.slice(1)];
  if (doubled) added = added.slice(1);
  const ending = ADDED_ENDINGS[added];
  if (!ending) return undefined;
  const open = lemmaIpa.trim()[0];
  if (open !== '/' && open !== '[') return undefined;
  const close = open === '/' ? '/' : ']';
  let ipa = lemmaIpa.trim().slice(1, -1).trim();
  if (!ipa) return undefined;
  if (!doubled && /^[aeiouäöü]/.test(added)) {
    const revoiced = REVOICED[ipa.slice(-1)];
    if (revoiced && revoiced[0].test(lowerLemma)) ipa = ipa.slice(0, -1) + revoiced[1];
  }
  ipa += ending;
  // A word that grew a syllable needs a stress mark, e.g. /taːk/ -> /ˈtaːɡə/
  if (!/[ˈˌ]/.test(ipa) && (ipa.match(IPA_VOWEL) ?? []).length > 1) ipa = `ˈ${ipa}`;
  return `${open}${ipa}${close}`;
}

// Separable particles of German verbs, longest first so zurück wins over zu, with how they sound when
// the verb's page has no IPA to take them from, e.g. the auf of aufgehört
const GERMAN_PARTICLES: [particle: string, ipa: string][] = (
  [
    ['ab', 'ap'], ['an', 'an'], ['auf', 'aʊ̯f'], ['aus', 'aʊ̯s'], ['bei', 'baɪ̯'], ['da', 'daː'], ['dar', 'daːɐ̯'],
    ['durch', 'dʊʁç'], ['ein', 'aɪ̯n'], ['entgegen', 'ɛntˈɡeːɡn̩'], ['fest', 'fɛst'], ['fort', 'fɔʁt'], ['frei', 'fʁaɪ̯'],
    ['heim', 'haɪ̯m'], ['her', 'heːɐ̯'], ['heran', 'hɛˈʁan'], ['herauf', 'hɛˈʁaʊ̯f'], ['heraus', 'hɛˈʁaʊ̯s'],
    ['herein', 'hɛˈʁaɪ̯n'], ['herum', 'hɛˈʁʊm'], ['herunter', 'hɛˈʁʊntɐ'], ['hin', 'hɪn'], ['hinauf', 'hɪˈnaʊ̯f'],
    ['hinaus', 'hɪˈnaʊ̯s'], ['hinein', 'hɪˈnaɪ̯n'], ['hinunter', 'hɪˈnʊntɐ'], ['hoch', 'hoːx'], ['kennen', 'ˈkɛnən'],
    ['los', 'loːs'], ['mit', 'mɪt'], ['nach', 'naːx'], ['um', 'ʊm'], ['vor', 'foːɐ̯'], ['voran', 'foˈʁan'],
    ['voraus', 'foˈʁaʊ̯s'], ['vorbei', 'foːɐ̯ˈbaɪ̯'], ['weg', 'vɛk'], ['weiter', 'ˈvaɪ̯tɐ'], ['wieder', 'ˈviːdɐ'],
    ['zu', 't͡suː'], ['zurück', 't͡suˈʁʏk'], ['zusammen', 't͡suˈzamən'], ['über', 'ˈyːbɐ'], ['unter', 'ˈʊntɐ'],
  ] as [string, string][]
).sort((a, b) => b[0].length - a[0].length);

/** A German past participle's separable particle and the rest, e.g. auf + gehört for aufgehört */
function splitGermanParticle(word: string): { particle: string; ipa: string; core: string } | undefined {
  const lower = word.toLowerCase();
  for (const [particle, ipa] of GERMAN_PARTICLES) {
    if (lower.startsWith(`${particle}ge`) && lower.length > particle.length + 4) {
      return { particle, ipa, core: lower.slice(particle.length) };
    }
  }
  return undefined;
}

/**
 * The verbs a German ge- past participle may be of by its spelling, most likely first, e.g. warten for
 * gewartet, wandern for gewandert, fahren for gefahren or aufhören for aufgehört. Empty for a word that
 * doesn't look like one.
 */
export function germanParticipleLemmas(word: string): string[] {
  const lower = word.toLowerCase();
  const split = splitGermanParticle(lower);
  const particle = split?.particle ?? '';
  const core = split?.core ?? lower;
  if (!core.startsWith('ge') || core.length < 5) return [];
  const body = core.slice(2);
  const lemmas: string[] = [];
  // e.g. gewartet (warten), gesagt (sagen), gewandert (wandern), gefahren (fahren)
  if (body.endsWith('et')) lemmas.push(`${body.slice(0, -2)}en`);
  if (body.endsWith('t')) lemmas.push(`${body.slice(0, -1)}en`, `${body.slice(0, -1)}n`);
  if (body.endsWith('en')) lemmas.push(body);
  return [...new Set(lemmas)].filter((l) => l.length >= 4).map((l) => particle + l);
}

/** The IPA without its slashes or brackets, e.g. ˈvaʁtn̩ for /ˈvaʁtn̩/ */
function unwrapIpa(ipaText: string): { open: string; close: string; ipa: string } | undefined {
  const text = ipaText.trim();
  const open = text[0];
  if (open !== '/' && open !== '[') return undefined;
  const close = open === '/' ? '/' : ']';
  if (!text.endsWith(close)) return undefined;
  const ipa = text.slice(1, -1).trim();
  return ipa ? { open, close, ipa } : undefined;
}

/** The IPA of a lemma split after the sounds of its particle, e.g. /ˈaʊ̯fˌhøːʁən/ -> ˈaʊ̯f + ˌhøːʁən */
function splitIpaAfter(ipa: string, particleIpa: string): [head: string, rest: string] | undefined {
  const bare = (s: string) => s.replace(/[ˈˌ.͜͡]/g, '');
  const target = bare(particleIpa);
  for (let i = 1; i < ipa.length; i++) {
    if (bare(ipa.slice(0, i)) !== target) continue;
    // Not in the middle of a sound, e.g. before the ̯ of aʊ̯
    if (/[̀-ͯːˑ]/.test(ipa[i])) continue;
    return [ipa.slice(0, i), ipa.slice(i)];
  }
  return undefined;
}

/** A ge- participle's IPA from its verb's, without any particle, e.g. warten /ˈvaʁtn̩/ -> gewartet /ɡəˈvaʁtət/ */
function geParticipleIpa(core: string, lemma: string, lemmaIpa: string): string | undefined {
  const body = core.slice(2);
  let ipa = lemmaIpa;
  if (body === lemma) {
    // A strong verb keeping its vowel, e.g. gefahren from fahren
  } else if (lemma.endsWith('en') && (body === `${lemma.slice(0, -2)}et` || body === `${lemma.slice(0, -2)}t`)) {
    // -en is said ən, ɛn or as a syllabic n̩, ŋ̩ or m̩
    const stem = ipa.replace(/(?:ə|ɛ)n$|[nŋm]̩$/, '');
    if (stem === ipa || !stem) return undefined;
    ipa = body.endsWith('et') && body === `${lemma.slice(0, -2)}et` ? `${stem}ət` : `${devoiceEnd(stem)}t`;
  } else if (lemma.endsWith('n') && body === `${lemma.slice(0, -1)}t`) {
    // e.g. gewandert from wandern /ˈvandɐn/, gesammelt from sammeln
    if (!ipa.endsWith('n')) return undefined;
    ipa = `${ipa.slice(0, -1)}t`;
  } else {
    return undefined;
  }
  // ge- is never stressed, so the verb keeps its stress, and a verb starting with a vowel is said with a
  // glottal stop after it, e.g. gearbeitet /ɡəˈʔaʁbaɪ̯tət/
  let stressMark = '';
  if (/^[ˈˌ]/.test(ipa)) {
    stressMark = 'ˈ';
    ipa = ipa.slice(1);
  } else if (!ipa.includes('ˈ')) stressMark = 'ˈ';
  if (/^[aeiouyøœɛɔəɐɪʊʏæɑ]/.test(ipa)) ipa = `ʔ${ipa}`;
  return `ɡə${stressMark}${ipa}`;
}

/**
 * A stem's last sound as said at the end of a syllable, e.g. leb- /leːb/ -> /leːp/ or hör- /høːr/ ->
 * /høːɐ̯/ as in gehört (Wiktionary writes German r as r or ʁ)
 */
function devoiceEnd(stem: string): string {
  return stem.replace(/[bdɡgvzʒ]$/, (c) => DEVOICED[c]).replace(/ː[rʁ]$/, 'ːɐ̯');
}

/**
 * The IPA of a German ge- past participle from its verb's IPA, e.g. gewartet from warten /ˈvaʁtn̩/ ->
 * /ɡəˈvaʁtət/, gefahren from fahren -> /ɡəˈfaːʁən/ or aufgehört from aufhören /ˈaʊ̯fˌhøːʁən/ ->
 * /ˈaʊ̯fɡəˌhøːɐ̯t/. Undefined for any other form or one whose vowel changes, e.g. gesungen.
 */
export function participleIpa(word: string, lemma: string, lemmaIpa: string): string | undefined {
  const lower = word.toLowerCase();
  const lowerLemma = lemma.toLowerCase();
  const wrapped = unwrapIpa(lemmaIpa);
  if (!wrapped) return undefined;
  const { open, close } = wrapped;
  const split = splitGermanParticle(lower);
  if (split && lowerLemma.startsWith(split.particle) && lowerLemma !== split.core.slice(2)) {
    const parts = splitIpaAfter(wrapped.ipa, split.ipa);
    if (!parts) return undefined;
    const core = geParticipleIpa(split.core, lowerLemma.slice(split.particle.length), parts[1].replace(/^ˌ/, 'ˈ'));
    if (!core) return undefined;
    return joinIpa([
      { title: split.particle, ipa: `${open}${parts[0]}${close}` },
      { title: split.core, ipa: `${open}${core}${close}` },
    ], 'German');
  }
  if (!lower.startsWith('ge')) return undefined;
  const ipa = geParticipleIpa(lower, lowerLemma, wrapped.ipa);
  return ipa ? `${open}${ipa}${close}` : undefined;
}

/**
 * The verb a German ge- past participle without a page of its own is of, e.g. warten for gewartet, found
 * by its spelling and kept only when the verb's conjugation table lists the participle
 */
export async function findGermanParticipleLemma(word: string, language: string): Promise<string | undefined> {
  if (!isGermanLanguage([language])) return undefined;
  const lower = word.toLowerCase();
  for (const lemma of germanParticipleLemmas(lower)) {
    const html = await fetchPageHtml(lemma);
    const section = html && getLanguageSection(html, language);
    if (section && section.toLowerCase().includes(`>${lower}<`)) return lemma;
  }
  return undefined;
}

/**
 * A German ge- past participle's IPA when its page has none, put together from its verb's, e.g. gewartet
 * from warten, or for a separable verb whose vowel changes, from its core's, e.g. auf + gehört for
 * aufgehört or mit + genommen for mitgenommen. The verb is the one its page is a form of, or else the one
 * whose conjugation lists it.
 */
export async function getParticipleIpa(word: string, section: string | undefined, language: string): Promise<{ ipa: string; lemma: string } | undefined> {
  if (!isGermanLanguage([language])) return undefined;
  const lower = word.toLowerCase();
  const split = splitGermanParticle(lower);
  if (!lower.startsWith('ge') && !split) return undefined;
  const lemma = (section ? getFormOfLemmas(section)[0] : undefined) ?? (await findGermanParticipleLemma(lower, language));
  if (!lemma) return undefined;
  const html = await fetchPageHtml(lemma);
  const lemmaIpa = html ? parseIpa(html, language)[0] : undefined;
  const ipa = lemmaIpa && participleIpa(lower, lemma, lemmaIpa);
  if (ipa) return { ipa, lemma };
  if (!split || !lemma.toLowerCase().startsWith(split.particle)) return undefined;
  const core = (await getWiktionaryPronunciation(split.core, language))?.ipa[0];
  if (!core) return undefined;
  return { ipa: joinIpa([{ title: split.particle, ipa: `/${split.ipa}/` }, { title: split.core, ipa: core }], language), lemma };
}

/**
 * A German form's IPA from its base word's, e.g. fang's from fangen's or Signale's from Signal's, with
 * the base word it came from
 */
export async function getStemIpa(word: string, section: string, language: string): Promise<{ ipa: string; lemma: string } | undefined> {
  if (!isGermanLanguage([language])) return undefined;
  for (const lemma of getFormOfLemmas(section)) {
    const lower = word.toLowerCase();
    const lowerLemma = lemma.toLowerCase();
    if (!lowerLemma.startsWith(lower) && !lower.startsWith(lowerLemma)) continue;
    const html = await fetchPageHtml(lemma);
    const lemmaIpa = html ? parseIpa(html, language)[0] : undefined;
    const ipa = lemmaIpa && (stemIpa(word, lemma, lemmaIpa) ?? endingIpa(word, lemma, lemmaIpa));
    if (ipa) return { ipa, lemma };
  }
  return undefined;
}

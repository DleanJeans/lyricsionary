import { splitIpas } from './ipaList';
import { getWiktionaryPronunciation } from './wiktionary';
import { saidTheSame } from './wordQuiz';
import { isCjkWord } from './cjkWords';

// A recognizer's guesses run to ten: only the first few different words are looked up
const MAX_HEARD = 4;
const MAX_WORDS = 6;
// Past this the try stands as not quite, rather than leave it open behind a slow or rate-limited Wiktionary
const TIMEOUT_MS = 6000;

const bare = (text: string) => text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');

/** The single words in what was heard, each once, best guess first */
export function heardToLookUp(alternatives: string[], max = MAX_HEARD): string[] {
  const words = new Map<string, string>();
  for (const part of alternatives.flatMap((heard) => heard.split(/\s+/))) {
    const word = bare(part);
    if (word && !isCjkWord(word) && !words.has(word.toLowerCase())) words.set(word.toLowerCase(), word);
  }
  return [...words.values()].slice(0, max);
}

async function ipasOf(word: string, language: string): Promise<string[]> {
  try {
    return (await getWiktionaryPronunciation(word, language))?.ipa ?? [];
  } catch {
    return [];
  }
}

/** A word to say, with the IPA saved for it where there is one */
export interface SaidWord {
  text: string;
  ipa?: string;
}

/**
 * For each word, what was heard that sounds the same by its IPA, e.g. "Quitter" for "quittais" (LYR-600).
 * One heard word counts for one word only. A word's saved IPA and its Wiktionary one both count.
 */
export async function findSaidBySound(words: SaidWord[], heard: string[], language: string): Promise<Map<number, string>> {
  const found = new Map<number, string>();
  const targets = words.slice(0, MAX_WORDS);
  if (!targets.length || !heard.length) return found;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => (timer = setTimeout(resolve, TIMEOUT_MS)));
  const check = async () => {
    const [wanted, got] = await Promise.all([
      Promise.all(targets.map(async (w) => [...splitIpas(w.ipa), ...(await ipasOf(w.text, language))])),
      Promise.all(heard.map((word) => ipasOf(word, language))),
    ]);
    const used = new Set<number>();
    wanted.forEach((ipas, i) => {
      const j = got.findIndex((other, k) => !used.has(k) && saidTheSame(ipas, other, language));
      if (j < 0) return;
      used.add(j);
      found.set(i, heard[j]);
    });
  };
  await Promise.race([check(), late]);
  clearTimeout(timer);
  return new Map(found);
}

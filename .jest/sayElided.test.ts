import { readFileSync } from 'node:fs';
import { sayLineWords } from '../src/utils/sayLine';
import { findSaidBySound } from '../src/utils/soundsAlike';
import { writtenIpa } from '../src/utils/wordForms';
import { ctxForWords } from '../src/utils/lineLanguage';
import { checkSpokenAnswer } from '../src/utils/wordQuiz';
import type { WordEntry } from '../src/types';

const PAGES: Record<string, string[]> = { è: ['/ɛ/'], "c'è": ['/t͡ʃɛ/'] };
vi.mock('../src/utils/wiktionary', async (original) => ({
  ...(await original<typeof import('../src/utils/wiktionary')>()),
  getWiktionaryPronunciation: vi.fn(async (word: string) => ({ ipa: PAGES[word.toLowerCase()] ?? [], audio: [] })),
}));

const word = (text: string, language: string, pronunciation: string) =>
  ({ id: text, word: text, language, pronunciation, contexts: [], history: [] }) as unknown as WordEntry;
const e = word('è', 'Italian', '/ɛ/');

describe('LYR-626: an elided word is said whole', () => {
  it('shows C\'è as the line writes it, curly apostrophe or not, counting for the saved è', () => {
    for (const line of ["C'è una luce", 'C’è una luce']) {
      const [first] = sayLineWords(line, ctxForWords([e])(['Italian']).findSavedEntry, Date.now());
      expect(first.text).toBe("C'è");
      expect(first.entry?.id).toBe('è');
    }
  });

  it('takes the whole word, not the part after the apostrophe', () => {
    expect(checkSpokenAnswer(["c'è"], "C'è")).toBe(true);
    expect(checkSpokenAnswer(['c’è'], "C'è")).toBe(true);
    expect(checkSpokenAnswer(['è'], "C'è")).toBe(false);
    expect(checkSpokenAnswer(["l'amore"], "l'amore")).toBe(true);
    expect(checkSpokenAnswer(['lamore'], 'l’amore')).toBe(true);
    for (const answer of ["l'amore", 'l’amore', "L'amour"]) expect(checkSpokenAnswer([answer.slice(2), `the ${answer.slice(2)}`], answer)).toBe(false);
    expect(checkSpokenAnswer(["j ai"], "j'ai")).toBe(true);
    expect(checkSpokenAnswer(['ai'], "j'ai")).toBe(false);
  });

  it("doesn't let è pass for C'è by sound", async () => {
    expect(writtenIpa(e, "C'è")).toBeUndefined();
    expect(writtenIpa(e, 'È')).toBe('/ɛ/');
    expect(writtenIpa({ ...e, formIpas: { "c'è": '/t͡ʃɛ/' } } as WordEntry, "C'è")).toBe('/t͡ʃɛ/');
    expect((await findSaidBySound([{ text: "C'è", ipa: writtenIpa(e, "C'è") }], ['è'], 'Italian')).size).toBe(0);
  });

  it('asks for the tapped word as its chip shows it', () => {
    const src = readFileSync('src/components/SayMore.tsx', 'utf8');
    expect(src).toContain('useSpeakWord({ word: text, ipa: writtenIpa(entry, text)');
    expect(src).toContain('Say <Text style={styles.oneWord}>{text}</Text> for Speaking');
  });
});

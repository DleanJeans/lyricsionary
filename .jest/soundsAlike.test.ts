import { findSaidBySound, heardToLookUp } from '../src/utils/soundsAlike';
import { saidTheSame } from '../src/utils/wordQuiz';

const PAGES: Record<string, string[]> = {
  quittais: ['/ki.tɛ/'],
  quitter: ['/ki.te/'],
  quitte: ['/kit/'],
  Lied: ['/liːt/'],
  Lid: ['/liːt/'],
  Bett: ['/bɛt/'],
  Beet: ['/beːt/'],
};

vi.mock('../src/utils/wiktionary', async (original) => ({
  ...(await original<typeof import('../src/utils/wiktionary')>()),
  getWiktionaryPronunciation: vi.fn(async (word: string) => ({ ipa: PAGES[word] ?? PAGES[word.toLowerCase()] ?? [], audio: [] })),
}));

describe('LYR-600: a heard word that sounds the same counts', () => {
  it('takes "Quitter" for "quittais"', async () => {
    const found = await findSaidBySound([{ text: 'quittais' }], heardToLookUp(['Quitter']), 'French');
    expect(found.get(0)).toBe('Quitter');
  });

  it('does not take a word that sounds different', async () => {
    expect((await findSaidBySound([{ text: 'quittais' }], ['quitte'], 'French')).size).toBe(0);
    expect((await findSaidBySound([{ text: 'Bett' }], ['Beet'], 'German')).size).toBe(0);
    expect((await findSaidBySound([{ text: 'xyz' }], ['abc'], 'French')).size).toBe(0);
  });

  it('merges final é and è in French only', () => {
    expect(saidTheSame(['/ki.te/'], ['/ki.tɛ/'], 'French')).toBe(true);
    expect(saidTheSame(['/te/'], ['/tɛ/'], 'German')).toBe(false);
    expect(saidTheSame(['/tɛt/'], ['/tet/'], 'French')).toBe(false);
  });

  it('uses the saved IPA too, and one heard word counts for one word', async () => {
    expect((await findSaidBySound([{ text: 'quittai', ipa: '/ki.te/' }], ['quitter'], 'French')).size).toBe(1);
    expect((await findSaidBySound([{ text: 'Lied' }, { text: 'Lied' }], ['Lid'], 'German')).size).toBe(1);
  });

  it('looks up each heard word once, only the first few', () => {
    expect(heardToLookUp(['Quitter.', 'quitter', 'qui te', 'quitté', 'guitare'])).toEqual(['Quitter', 'qui', 'te', 'quitté']);
  });
});

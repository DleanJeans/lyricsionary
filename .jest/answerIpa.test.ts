import { readFileSync } from 'fs';
import { useAnswerIpa } from '../src/hooks/useAnswerIpa';
import { answerOptionIpa, pickResultOptions } from '../src/utils/pickResult';
import { preloadedIpaKey, setPreloadedWord } from '../src/utils/preloadedIpa';

const lookups = vi.hoisted(() => ({ ipa: [] as string[], enabled: [] as boolean[] }));
vi.mock('../src/hooks/useWiktionaryPronunciation', () => ({
  useWiktionaryPronunciation: (_word: string, _language: string, { enabled }: { enabled: boolean }) => {
    lookups.enabled.push(enabled);
    return { ipa: enabled ? lookups.ipa : [], audio: [], loaded: true, pending: false };
  },
}));

// LYR-410: the result card and the answer's option show an IPA even when the word was saved without one
describe('IPA on the review result cards', () => {
  beforeEach(() => {
    lookups.ipa = [];
    lookups.enabled = [];
  });

  it('shows the saved IPA without a lookup', () => {
    expect(useAnswerIpa('veux', 'French', 'vø')).toBe('vø');
    expect(lookups.enabled).toEqual([false]);
  });

  it('looks up a word saved without one', () => {
    expect(useAnswerIpa('monobloc', 'French', undefined)).toBeUndefined();
    lookups.ipa = ['/mɔ.nɔ.blɔk/', '/mo.no.blɔk/'];
    expect(useAnswerIpa('monobloc', 'French', undefined)).toBe('mɔ.nɔ.blɔk');
    expect(lookups.enabled).toEqual([true, true]);
  });

  it('takes the one the reader preloaded before asking Wiktionary', () => {
    setPreloadedWord(preloadedIpaKey('French', 'chaise'), { ipa: '/ʃɛz/' });
    expect(useAnswerIpa('chaise', 'French', undefined)).toBe('ʃɛz');
    expect(lookups.enabled).toEqual([false]);
  });

  it('puts it on the answer option, once the word was said', () => {
    const entry = { word: 'monobloc', language: 'French' };
    const right = pickResultOptions(['unitary', 'soft'], 0, 0, 'meaning', entry, [])[0];
    expect(right).toEqual({ text: 'unitary', state: 'right', note: 'monobloc' });
    expect(answerOptionIpa(right, 'meaning', 'monobloc', true, 'mɔ.nɔ.blɔk').ipa).toBeUndefined();
    expect(answerOptionIpa(right, 'meaning', 'monobloc', false, 'mɔ.nɔ.blɔk').ipa).toBe('mɔ.nɔ.blɔk');
    // A saved one stays, hidden until it's said
    const saved = { ...right, ipa: 'x' };
    expect(answerOptionIpa(saved, 'meaning', 'monobloc', false, 'y').ipa).toBe('x');
    expect(answerOptionIpa(saved, 'meaning', 'monobloc', true, 'y').ipa).toBeUndefined();
  });

  it('keeps the word’s IPA off another form of it picked for a line', () => {
    const option = (text: string) => ({ text, state: 'right' as const });
    expect(answerOptionIpa(option('Chaise'), 'lyric', 'chaise', false, 'ʃɛz').ipa).toBe('ʃɛz');
    expect(answerOptionIpa(option('chaises'), 'lyric', 'chaise', false, 'ʃɛz').ipa).toBeUndefined();
  });

  it('gives both cards the same IPA, and the say-it row only the saved one', () => {
    const review = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(review).toMatch(/const answerIpa = useAnswerIpa\(entry\.word, entry\.language, savedIpa\)/);
    expect(review).toMatch(/ipa=\{sayItOpen \? undefined : answerIpa\}/);
    expect(review).toMatch(/^\s*answerIpa=\{answerIpa\}$/m);
    expect(review).toMatch(/<SayItRow entry=\{current\} ipa=\{savedIpa\}/);
  });
});

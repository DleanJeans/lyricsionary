import type { WordEntry } from '../src/types';
import { buildLangCtx } from '../src/utils/langCtx';

const entry = (over: Partial<WordEntry>): WordEntry => ({
  id: over.word ?? 'x',
  word: 'x',
  language: 'French',
  pronunciation: '',
  contexts: [],
  lastLookedUp: 0,
  ...over,
});


describe('German lyric words keep case', () => {
  const noun = entry({ word: 'Muss', language: 'German', id: 'noun' });
  it('a lowercase word is not a saved noun spelled like it', () => {
    const ctx = buildLangCtx([noun], ['German']);
    expect(ctx.findSavedEntry('muss')).toBeUndefined();
    expect(ctx.findSavedEntry('Muss')).toBe(noun);
  });
  it('a lowercase word still finds its own lowercase entry', () => {
    const verb = entry({ word: 'muss', language: 'German', id: 'verb' });
    const ctx = buildLangCtx([noun, verb], ['German']);
    expect(ctx.findSavedEntry('muss')).toBe(verb);
    expect(ctx.findSavedEntry('Muss')).toBe(noun);
  });
  it('other languages still match without case', () => {
    const fr = entry({ word: 'Paris', language: 'French', id: 'fr' });
    expect(buildLangCtx([fr], ['French']).findSavedEntry('paris')).toBe(fr);
  });
});

import { describe, expect, it } from 'vitest';
import { withSavedAudio } from '../src/hooks/useWiktionaryPronunciation';
import { parseRegionalIpa } from '../src/languages/portuguese';
import type { WiktionaryPronunciation } from '../src/utils/wiktionary';

// LYR-162: a saved Portuguese word with recordings (e.g. uma) got no Brazilian or European IPA suggestion,
// because the saved recordings replaced the whole page result and its `regional` IPA was dropped

// The Portuguese pronunciation list of uma, shaped like Wiktionary's rendered pt-IPA
const UMA_SECTION = `<div class="mw-heading mw-heading3"><h3 id="Pronunciation">Pronunciation</h3></div>
<ul><li><span class="ib-brac qualifier-brac">(</span><span class="ib-content qualifier-content"><a href="https://en.wikipedia.org/wiki/Brazilian_Portuguese" class="extiw" title="w:Brazilian Portuguese">Brazil</a></span><span class="ib-brac qualifier-brac">)</span> <a href="/wiki/Wiktionary:International_Phonetic_Alphabet" title="Wiktionary:International Phonetic Alphabet">IPA</a><sup>(<a href="/wiki/Appendix:Portuguese_pronunciation" title="Appendix:Portuguese pronunciation">key</a>)</sup>: <span class="IPA nowrap">/ˈũ.ɐ/</span>, <span class="IPA nowrap">/ũ.mɐ/</span></li>
<li><span class="ib-brac qualifier-brac">(</span><span class="ib-content qualifier-content"><a href="https://en.wikipedia.org/wiki/European_Portuguese" class="extiw" title="w:European Portuguese">Portugal</a></span><span class="ib-brac qualifier-brac">)</span> <a href="/wiki/Wiktionary:International_Phonetic_Alphabet" title="Wiktionary:International Phonetic Alphabet">IPA</a><sup>(<a href="/wiki/Appendix:Portuguese_pronunciation" title="Appendix:Portuguese pronunciation">key</a>)</sup>: <span class="IPA nowrap">/ˈu.mɐ/</span></li>
<li><span class="ib-brac qualifier-brac">(</span><span class="ib-content qualifier-content">Northeast Brazil</span><span class="ib-brac qualifier-brac">)</span> <a href="/wiki/Wiktionary:International_Phonetic_Alphabet" title="Wiktionary:International Phonetic Alphabet">IPA</a><sup>(<a href="/wiki/Appendix:Portuguese_pronunciation" title="Appendix:Portuguese pronunciation">key</a>)</sup>: <span class="IPA nowrap">/ˈũ.ɐ/</span></li></ul>`;

const savedAudio = [{ title: 'Pt-br-uma.ogg', url: 'https://example.org/Pt-br-uma.mp3', label: 'Brazil (São Paulo)' }];

describe('saved Portuguese word: Wiktionary IPA suggestions (LYR-162)', () => {
  it('reads Brazil and Portugal IPA from the uma pronunciation list', () => {
    expect(parseRegionalIpa(UMA_SECTION)).toEqual({ br: ['/ˈũ.ɐ/', '/ũ.mɐ/'], pt: ['/ˈu.mɐ/'] });
  });

  it('keeps the regional IPA when the word has saved recordings', () => {
    const regional = parseRegionalIpa(UMA_SECTION);
    const page: WiktionaryPronunciation = { ipa: [...regional.br, ...regional.pt], regional, audio: [] };
    const result = withSavedAudio(page, savedAudio, false);
    expect(result.regional).toEqual({ br: ['/ˈũ.ɐ/', '/ũ.mɐ/'], pt: ['/ˈu.mɐ/'] });
    expect(result.audio).toBe(savedAudio);
    expect(result.loaded).toBe(true);
  });

  it('keeps a guessed IPA and what it was put together from', () => {
    const page: WiktionaryPronunciation = { ipa: ['/faŋ/'], audio: [], derivedFrom: ['fangen'] };
    expect(withSavedAudio(page, savedAudio, false).derivedFrom).toEqual(['fangen']);
  });

  it('shows the saved recordings while the page is still loading', () => {
    expect(withSavedAudio(null, savedAudio, true)).toEqual({ ipa: [], audio: savedAudio, loaded: true, pending: true });
  });

  it('a word without saved recordings is unchanged', () => {
    const page: WiktionaryPronunciation = { ipa: ['/x/'], audio: [] };
    expect(withSavedAudio(page, undefined, false)).toEqual({ ipa: ['/x/'], audio: [], loaded: true, pending: false });
    expect(withSavedAudio(null, undefined, true)).toEqual({ ipa: [], audio: [], loaded: false, pending: true });
  });
});

import { getLanguageSection, getWiktionaryPronunciation, joinIpa, parseAudio, affixIpaFromWord, parseEtymologyParts, parseIpa } from '../src/utils/wiktionary';
import { parseChineseSeeTarget } from '../src/languages/chinese';
import { endingIpa, stemIpa } from '../src/languages/german/ipa';
import amour from './fixtures/wiktionary/parse-amour.json';
import corazon from './fixtures/wiktionary/parse-corazón.json';
import immer from './fixtures/wiktionary/parse-immer.json';
import liebe from './fixtures/wiktionary/parse-Liebe.json';
import steuerberater from './fixtures/wiktionary/parse-Steuerberater.json';

// Real parse API responses (prop=text), fetched with an Android WebView user agent
const pages: Record<string, { parse: { text: string } }> = { amour, 'corazón': corazon, immer, Liebe: liebe, Steuerberater: steuerberater };
const page = (title: string): string => pages[title].parse.text;

describe('getLanguageSection', () => {
  it('finds the section under the language heading', () => {
    const section = getLanguageSection(page('immer'), 'German');
    expect(section).toContain('De-immer.ogg');
    expect(section).not.toContain('Nl-immer.ogg');
  });

  it('matches multi-word languages by their heading id', () => {
    expect(getLanguageSection(page('immer'), 'Alemannic German')).toContain('Gsw-züritüütsch-immer.ogg');
  });

  it('returns undefined for a language without a section', () => {
    expect(getLanguageSection(page('Liebe'), 'French')).toBeUndefined();
  });
});

describe('parseAudio', () => {
  it('lists the recordings with their accents, preferring the MP3 transcode', () => {
    expect(parseAudio(page('Liebe'), 'German')).toEqual([
      {
        title: 'De-Liebe2.ogg',
        url: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/d/de/De-Liebe2.ogg/De-Liebe2.ogg.mp3',
        label: 'Germany (Berlin)',
      },
      {
        title: 'De-Liebe.ogg',
        url: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/d/dd/De-Liebe.ogg/De-Liebe.ogg.mp3',
        label: '',
      },
    ]);
  });

  it('keeps only the requested language', () => {
    expect(parseAudio(page('immer'), 'German').map((a) => a.title)).toEqual(['De-immer.ogg', 'De-immer2.ogg', 'De-at-immer.ogg']);
    expect(parseAudio(page('immer'), 'Dutch').map((a) => a.title)).toEqual(['Nl-immer.ogg']);
    expect(parseAudio(page('amour'), 'English').map((a) => a.title)).toEqual(['LL-Q1860_(eng)-Vealhurl-amour.wav']);
  });

  it('reads Lingua Libre WAV recordings', () => {
    expect(parseAudio(page('corazón'), 'Spanish')).toEqual([
      {
        title: 'LL-Q1321_(spa)-Rodelar-corazón.wav',
        url: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/b/bc/LL-Q1321_%28spa%29-Rodelar-coraz%C3%B3n.wav/LL-Q1321_%28spa%29-Rodelar-coraz%C3%B3n.wav.mp3',
        label: 'Spain',
      },
    ]);
  });

  it('labels every French recording of amour', () => {
    const audio = parseAudio(page('amour'), 'French');
    expect(audio).toHaveLength(8);
    expect(audio.every((a) => a.url.startsWith('https://upload.wikimedia.org/') && a.url.endsWith('.mp3'))).toBe(true);
  });

  it('falls back to the original file without an MP3 transcode', () => {
    const html =
      '<div class="mw-heading mw-heading2"><h2 id="German">German</h2></div><table class="audiotable"><tr><td>Audio:</td>' +
      '<td><audio data-mwtitle="De-x.ogg"><source src="//upload.wikimedia.org/x.ogg?a=1&amp;b=2" type="audio/ogg"/></audio></td></tr></table>';
    expect(parseAudio(html, 'German')).toEqual([{ title: 'De-x.ogg', url: 'https://upload.wikimedia.org/x.ogg?a=1&b=2', label: '' }]);
  });
});

describe('parseIpa', () => {
  it('reads the phonemic transcriptions without rhymes', () => {
    expect(parseIpa(page('Liebe'), 'German')).toEqual(['/ˈliːbə/']);
    expect(parseIpa(page('amour'), 'French')).toEqual(['/a.muʁ/']);
  });

  it('skips narrow transcriptions and partial ones', () => {
    expect(parseIpa(page('corazón'), 'Spanish')).toEqual(['/koɾaˈθon/', '/koɾaˈson/']);
    expect(parseIpa(page('amour'), 'English')).toEqual(['/ˈæmə(ɹ)/', '/əˈmʊə/', '/aˈmʊə/']);
  });

  it('falls back to the narrow transcription without a phonemic one', () => {
    expect(parseIpa(page('Steuerberater'), 'German')).toEqual(['[ˈʃtɔɪ̯ɐbəˌʁaːtɐ]']);
  });
});

describe('getWiktionaryPronunciation', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('tries the lowercase page of a capitalized word, never the capitalized page of a lowercase one', async () => {
    const pages: Record<string, unknown> = {
      liebe: { parse: { title: 'liebe', text: '<div class="mw-heading mw-heading2"><h2 id="German">German</h2></div><p>no audio</p>' } },
      Liebe: { parse: { title: 'Liebe', text: page('Liebe') } },
    };
    globalThis.fetch = vi.fn(async (url: string) => {
      const title = decodeURIComponent(url.split('page=').pop() ?? '');
      return { ok: true, status: 200, json: async () => pages[title] ?? { error: { code: 'missingtitle' } } };
    }) as unknown as typeof fetch;
    const pronunciation = await getWiktionaryPronunciation('liebe', 'German');
    expect(pronunciation?.ipa).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('page=Liebe'), expect.anything());
  });

  it('resolves an empty list for a missing page and null on failure', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ error: { code: 'missingtitle' } }) })) as unknown as typeof fetch;
    expect(await getWiktionaryPronunciation('xyzzy', 'German')).toEqual({ ipa: [], audio: [] });
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getWiktionaryPronunciation('qwerty', 'German')).toBeNull();
  });
});

const german = (body: string) => `<div class="mw-heading mw-heading2"><h2 id="German">German</h2></div>${body}`;
const etymology = (body: string) =>
  `<div class="mw-heading mw-heading3"><h3 id="Etymology">Etymology</h3></div><p>${body}\n</p>`;
const mention = (title: string, gloss?: string) =>
  `<i class="Latn mention" lang="de"><a href="/wiki/${encodeURIComponent(title)}#German" title="${title}">${title}</a></i>` +
  (gloss
    ? ` <span class="mention-gloss-paren annotation-paren">(</span><span class="mention-gloss-double-quote">“</span>` +
      `<span class="mention-gloss">${gloss}</span><span class="mention-gloss-double-quote">”</span>` +
      `<span class="mention-gloss-paren annotation-paren">)</span>`
    : '');
const ipaList = (...ipa: string[]) => `<ul><li>IPA: ${ipa.map((i) => `<span class="IPA nowrap">${i}</span>`).join(', ')}</li></ul>`;

describe('parseEtymologyParts', () => {
  it('reads the parts of a compound', () => {
    expect(parseEtymologyParts(page('Steuerberater'), 'German')).toEqual(['Steuer', 'Berater']);
  });

  it('reads a word and its suffix', () => {
    expect(parseEtymologyParts(german(etymology(`${mention('leicht')} +&#8206; ${mention('-igkeit')}`)), 'German')).toEqual(['leicht', '-igkeit']);
  });

  it('ignores words it only comes from', () => {
    const html = german(etymology(`From <span class="etyl">Middle High German</span> <i class="Latn mention" lang="gmh"><a href="/wiki/l%C4%ABhtecheit#Middle_High_German">līhtecheit</a></i>.`));
    expect(parseEtymologyParts(html, 'German')).toEqual([]);
    expect(parseEtymologyParts(german(etymology(`Related to ${mention('leicht')} and ${mention('Licht')}.`)), 'German')).toEqual([]);
  });
});

describe('joinIpa', () => {
  it('stresses the first word of a compound most', () => {
    expect(joinIpa([{ title: 'Steuer', ipa: '/ˈʃtɔɪ̯ɐ/' }, { title: 'Berater', ipa: '/bəˈʁaːtɐ/' }], 'German')).toBe('/ˈʃtɔɪ̯ɐbəˌʁaːtɐ/');
  });

  it('drops a suffix’s hyphen and stresses a one-syllable word', () => {
    expect(joinIpa([{ title: 'leicht', ipa: '/laɪ̯çt/' }, { title: '-igkeit', ipa: '/-ɪçkaɪ̯t/' }], 'German')).toBe('/ˈlaɪ̯çtɪçkaɪ̯t/');
  });

  it('lets a stressed suffix take the stress', () => {
    expect(joinIpa([{ title: 'Bäcker', ipa: '/ˈbɛkɐ/' }, { title: '-ei', ipa: '/-ˈaɪ̯/' }], 'German')).toBe('/bɛkɐˈaɪ̯/');
  });

  it('adds no stress where the language marks none', () => {
    expect(joinIpa([{ title: 'porte', ipa: '/pɔʁt/' }, { title: 'monnaie', ipa: '/mɔ.nɛ/' }], 'French')).toBe('/pɔʁtmɔ.nɛ/');
  });
});

describe('getWiktionaryPronunciation from etymology parts', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const serve = (texts: Record<string, string>) => {
    globalThis.fetch = vi.fn(async (url: string) => {
      const title = decodeURIComponent(url.split('page=').pop() ?? '');
      const text = texts[title];
      return { ok: true, status: 200, json: async () => (text ? { parse: { title, text } } : { error: { code: 'missingtitle' } }) };
    }) as unknown as typeof fetch;
  };

  it('puts Leichtigkeit’s IPA together from leicht and -igkeit', async () => {
    serve({
      Leichtigkeit: german(etymology(`${mention('leicht')} +&#8206; ${mention('-igkeit')}`)),
      leicht: german(ipaList('/laɪ̯çt/')),
      '-igkeit': german(ipaList('/-ɪçkaɪ̯t/')),
    });
    expect(await getWiktionaryPronunciation('Leichtigkeit', 'German')).toEqual({
      ipa: ['/ˈlaɪ̯çtɪçkaɪ̯t/'],
      audio: [],
      derivedFrom: ['leicht', '-igkeit'],
    });
  });

  it('goes one level deeper for a part without IPA', async () => {
    serve({
      Fröhlichkeit: german(etymology(`${mention('fröhlich')} +&#8206; ${mention('-keit')}`)),
      fröhlich: german(etymology(`${mention('froh', 'happy')} +&#8206; ${mention('-lich')}`)),
      froh: german(ipaList('/fʁoː/')),
      '-lich': german(ipaList('/-lɪç/')),
      '-keit': german(ipaList('/kaɪ̯t/', '[kaɪ̯t]')),
    });
    const pronunciation = await getWiktionaryPronunciation('Fröhlichkeit', 'German');
    expect(pronunciation?.ipa).toEqual(['/ˈfʁoːlɪçkaɪ̯t/']);
    expect(pronunciation?.derivedFrom).toEqual(['fröhlich', '-keit']);
  });

  it('gives up when a part has no IPA', async () => {
    serve({
      // Pages are cached across tests, so these are new titles
      Heiterkeit: german(etymology(`${mention('heiter')} +&#8206; ${mention('-kei')}`)),
      heiter: german(ipaList('/ˈhaɪ̯tɐ/')),
    });
    expect(await getWiktionaryPronunciation('Heiterkeit', 'German')).toEqual({ ipa: [], audio: [] });
  });
});

describe('stemIpa', () => {
  it('drops -en from the infinitive’s IPA, without stress on one syllable', () => {
    expect(stemIpa('fang', 'fangen', '/ˈfaŋən/')).toBe('/faŋ/');
    expect(stemIpa('fang', 'fangen', '[ˈfaŋŋ̩]')).toBe('[faŋ]');
    expect(stemIpa('lauf', 'laufen', '/ˈlaʊ̯fn̩/')).toBe('/laʊ̯f/');
    expect(stemIpa('find', 'finden', '/ˈfɪndn̩/')).toBe('/fɪnt/');
  });

  it('devoices the last sound, as German does at the end of a word', () => {
    expect(stemIpa('sag', 'sagen', '/ˈzaːɡn̩/')).toBe('/zaːk/');
    expect(stemIpa('leb', 'leben', '/ˈleːbm̩/')).toBe('/leːp/');
  });

  it('keeps the stress when more than one syllable is left', () => {
    expect(stemIpa('erzähl', 'erzählen', '/ɛɐ̯ˈt͡sɛːlən/')).toBe('/ɛɐ̯ˈt͡sɛːl/');
  });

  it('turns -en into ə for a form that drops only the n', () => {
    expect(stemIpa('sage', 'sagen', '/ˈzaːɡn̩/')).toBe('/ˈzaːɡə/');
    expect(stemIpa('fange', 'fangen', '/ˈfaŋən/')).toBe('/ˈfaŋə/');
  });

  it('drops the n of -ern and -eln verbs', () => {
    expect(stemIpa('wander', 'wandern', '/ˈvandɐn/')).toBe('/ˈvandɐ/');
    expect(stemIpa('sammel', 'sammeln', '/ˈzaməln/')).toBe('/ˈzaməl/');
  });

  it('gives up on forms that change more than the ending', () => {
    expect(stemIpa('fängt', 'fangen', '/ˈfaŋən/')).toBeUndefined();
    expect(stemIpa('fing', 'fangen', '/ˈfaŋən/')).toBeUndefined();
  });
});

describe('getWiktionaryPronunciation of a verb form', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const formOf = (lemma: string) =>
    `<ol><li><span class="form-of-definition use-with-mention">singular imperative of <span class="form-of-definition-link">` +
    `<i class="Latn mention" lang="de"><a href="/wiki/${lemma}#German" title="${lemma}">${lemma}</a></i></span></span></li></ol>`;

  it('takes fang’s IPA from fangen', async () => {
    const texts: Record<string, string> = {
      fang: german(`<div class="mw-heading mw-heading3"><h3 id="Verb">Verb</h3></div>${formOf('fangen')}`),
      fangen: german(ipaList('/ˈfaŋən/', '[ˈfaŋŋ̩]')),
    };
    globalThis.fetch = vi.fn(async (url: string) => {
      const title = decodeURIComponent(url.split('page=').pop() ?? '');
      const text = texts[title];
      return { ok: true, status: 200, json: async () => (text ? { parse: { title, text } } : { error: { code: 'missingtitle' } }) };
    }) as unknown as typeof fetch;
    expect(await getWiktionaryPronunciation('fang', 'German')).toEqual({ ipa: ['/faŋ/'], audio: [], derivedFrom: ['fangen'] });
  });
});

describe('endingIpa', () => {
  it('adds the ending’s sound to the base word', () => {
    expect(endingIpa('Signale', 'Signal', '/zɪˈɡnaːl/')).toBe('/zɪˈɡnaːlə/');
    expect(endingIpa('Blumen', 'Blume', '/ˈbluːmə/')).toBe('/ˈbluːmən/');
    expect(endingIpa('schöner', 'schön', '/ʃøːn/')).toBe('/ˈʃøːnɐ/');
    expect(endingIpa('Autos', 'Auto', '/ˈaʊ̯to/')).toBe('/ˈaʊ̯tos/');
  });

  it('voices a last sound again before the ending', () => {
    expect(endingIpa('Tage', 'Tag', '/taːk/')).toBe('/ˈtaːɡə/');
    expect(endingIpa('Hunde', 'Hund', '/hʊnt/')).toBe('/ˈhʊndə/');
    expect(endingIpa('Preise', 'Preis', '/pʁaɪ̯s/')).toBe('/ˈpʁaɪ̯zə/');
    expect(endingIpa('richtige', 'richtig', '/ˈʁɪçtɪç/')).toBe('/ˈʁɪçtɪɡə/');
    expect(endingIpa('Betten', 'Bett', '/bɛt/')).toBe('/ˈbɛtən/');
  });

  it('reads a doubled last letter once', () => {
    expect(endingIpa('Freundinnen', 'Freundin', '/ˈfʁɔɪ̯ndɪn/')).toBe('/ˈfʁɔɪ̯ndɪnən/');
    expect(endingIpa('Busse', 'Bus', '/bʊs/')).toBe('/ˈbʊsə/');
  });

  it('gives up on forms that change more than the ending', () => {
    expect(endingIpa('Häuser', 'Haus', '/haʊ̯s/')).toBeUndefined();
    expect(endingIpa('Signalxyz', 'Signal', '/zɪˈɡnaːl/')).toBeUndefined();
  });
});

describe('affixIpaFromWord', () => {
  it('uses the word an affix comes from', () => {
    expect(affixIpaFromWord('scheiß-', 'Scheiß', '/ʃaɪ̯s/')).toBe('/ʃaɪ̯s/');
    expect(affixIpaFromWord('scheiß-', 'Scheiße', '/ˈʃaɪ̯sə/')).toBe('/ˈʃaɪ̯s/');
    expect(affixIpaFromWord('scheiß-', 'Mist', '/mɪst/')).toBeUndefined();
  });
});

describe('getWiktionaryPronunciation through an affix’s etymology', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('puts scheißkalt together from Scheiß and kalt', async () => {
    const texts: Record<string, string> = {
      scheißkalt: german(etymology(`${mention('scheiß-')} +&#8206; ${mention('kalt')}`)),
      'scheiß-': german(etymology(`From ${mention('Scheiß')}.`)),
      Scheiß: german(etymology(`Clipping of ${mention('Scheiße')}.`) + ipaList('/ʃaɪ̯s/')),
      kalt: german(ipaList('/kalt/')),
    };
    globalThis.fetch = vi.fn(async (url: string) => {
      const title = decodeURIComponent(url.split('page=').pop() ?? '');
      const text = texts[title];
      return { ok: true, status: 200, json: async () => (text ? { parse: { title, text } } : { error: { code: 'missingtitle' } }) };
    }) as unknown as typeof fetch;
    expect(await getWiktionaryPronunciation('scheißkalt', 'German')).toEqual({
      ipa: ['/ˈʃaɪ̯sˌkalt/'],
      audio: [],
      derivedFrom: ['scheiß-', 'kalt'],
    });
  });
});

describe('parseChineseSeeTarget', () => {
  const box = (body: string) =>
    `<div class="mw-heading mw-heading2"><h2 id="Chinese">Chinese</h2></div>${body}`;

  it('follows the box of a simplified character to its traditional form', () => {
    const html = box(
      '<div class="NavFrame"><div class="NavHead">For pronunciation and definitions of <span class="Hani">财</span> – see ' +
        '<span class="Hani"><a href="/wiki/%E8%B2%A1" title="財">財</a></span> (“<a href="/wiki/wealth">wealth</a>”).</div>' +
        '<div class="NavContent">(<i>This character is the simplified form of <a href="/wiki/%E8%B2%A1" title="財">財</a></i>).</div></div>',
    );
    expect(parseChineseSeeTarget(html)).toBe('財');
  });

  it('follows a simplified compound', () => {
    const html = box('<p>For pronunciation and definitions of 开始 &#8211; see <a title="開始" href="/wiki/x">開始</a>.</p>');
    expect(parseChineseSeeTarget(html)).toBe('開始');
  });

  it('leaves pages with their own definitions alone', () => {
    expect(parseChineseSeeTarget(box('<ol><li>wealth</li></ol>'))).toBeUndefined();
    expect(parseChineseSeeTarget('<div class="mw-heading mw-heading2"><h2 id="German">German</h2></div>see <a title="x">x</a>')).toBeUndefined();
  });
});

describe('French plural audio', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const serve = (texts: Record<string, string>) => {
    globalThis.fetch = vi.fn(async (url: string) => {
      const title = decodeURIComponent(url.split('page=').pop() ?? '');
      const text = texts[title];
      return { ok: true, status: 200, json: async () => (text ? { parse: { title, text } } : { error: { code: 'missingtitle' } }) };
    }) as unknown as typeof fetch;
  };
  const french = (body: string) => `<div class="mw-heading mw-heading2"><h2 id="French">French</h2></div>${body}`;
  const formOf = (type: string, lemma: string) =>
    french(`<ol><li><span class="form-of-definition use-with-mention">${type} of <span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a href="/wiki/${lemma}#French" title="${lemma}">${lemma}</a></i></span></span></li></ol>`);
  const recording = (word: string) =>
    `<table class="audiotable"><tr><td>Audio:</td><td class="audiofile"><audio data-mwtitle="Fr-${word}.ogg"><source src="//upload.wikimedia.org/${word}.mp3" type="audio/mpeg"></audio></td></tr></table>`;
  const spoken = (word: string, ipa: string) => french(`<span class="IPA">${ipa}</span>${recording(word)}`);
  const titles = async (word: string) => (await getWiktionaryPronunciation(word, 'French'))?.audio.map((a) => a.title);

  it('takes the base form’s recordings for conflictuelles', async () => {
    serve({ conflictuelles: formOf('feminine plural', 'conflictuel'), conflictuel: spoken('conflictuel', '/kɔ̃.flik.tɥɛl/') });
    expect(await titles('conflictuelles')).toEqual(['Fr-conflictuel.ogg']);
  });

  it('prefers the singular’s own recordings', async () => {
    serve({ petites: formOf('feminine plural', 'petit'), petite: spoken('petite', '/pə.tit/'), petit: spoken('petit', '/pə.ti/') });
    expect(await titles('petites')).toEqual(['Fr-petite.ogg']);
  });

  it('never takes a base form that sounds different', async () => {
    serve({ grandes: formOf('feminine plural', 'grand'), grand: spoken('grand', '/ɡʁɑ̃/') });
    expect(await titles('grandes')).toEqual([]);
    serve({ travaux: formOf('plural', 'travail'), travail: spoken('travail', '/tʁa.vaj/') });
    expect(await titles('travaux')).toEqual([]);
  });
});

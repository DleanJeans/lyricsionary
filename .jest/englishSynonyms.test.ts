import { parseEnglishSynonyms, synonymKey, withSynonyms } from '../src/utils/englishSynonyms';

const link = (word: string) => `<span class="Latn" lang="en"><a href="/wiki/${word}#English" title="${word}">${word}</a></span>`;
const nyms = (words: string[]) =>
  `<dl><dd><span class="nyms synonym"><span style="font-size: smaller">Synonyms:</span> ${words.map(link).join(', ')}; <i>see also</i> <a href="/wiki/Thesaurus:abash" title="Thesaurus:abash">Thesaurus:abash</a></span></dd></dl>`;

// Shaped like en.wiktionary.org's parse HTML for "humiliate"
const page = [
  '<div class="mw-heading mw-heading2"><h2 id="English">English</h2></div>',
  '<div class="mw-heading mw-heading3"><h3 id="Noun">Noun</h3></div><ol><li>A made-up noun sense.',
  nyms(['letdown']),
  '</li></ol>',
  '<div class="mw-heading mw-heading3"><h3 id="Verb">Verb</h3></div><ol>',
  '<li>To cause to be ashamed.',
  nyms(['debase', 'demean', 'disgrace', 'mortify', 'shame']),
  '</li><li>To make humble.',
  nyms(['debase', 'demote', 'humble']),
  '</li></ol>',
  '<div class="mw-heading mw-heading2"><h2 id="Latin">Latin</h2></div><ol><li>x',
  nyms(['latinword']),
  '</li></ol>'
].join('');

describe('English synonyms of meaning suggestions', () => {
  it("reads the first sense's synonyms of the part of speech, without Thesaurus links", () => {
    expect(parseEnglishSynonyms(page, 'Verb')).toEqual(['debase', 'demean', 'disgrace', 'mortify', 'shame']);
    expect(parseEnglishSynonyms(page, 'noun')).toEqual(['letdown']);
    expect(parseEnglishSynonyms(page)).toEqual(['letdown']);
    expect(parseEnglishSynonyms('<div class="mw-heading mw-heading2"><h2 id="French">French</h2></div>' + nyms(['x']))).toEqual([]);
  });

  it("puts each meaning's synonyms right after it, once, without the meanings already there", () => {
    const definitions = [
      { partOfSpeech: 'Verb', text: 'to humiliate' },
      { partOfSpeech: 'Verb', text: 'to shame' }
    ];
    const synonyms = new Map([[synonymKey('humiliate', 'Verb'), { direct: ['debase', 'shame', 'demean'], deeper: [['discredit', 'debase']] }]]);
    expect(withSynonyms(definitions, synonyms, 'humilier')).toEqual([
      { partOfSpeech: 'Verb', text: 'to humiliate' },
      { partOfSpeech: 'Verb', text: 'to debase', synonymOf: 'humiliate' },
      { partOfSpeech: 'Verb', text: 'to demean', synonymOf: 'humiliate' },
      { partOfSpeech: 'Verb', text: 'to shame' },
      // The synonyms of synonyms are at the end (LYR-568)
      { partOfSpeech: 'Verb', text: 'to discredit', synonymOf: 'humiliate' }
    ]);
    // A conjugated verb's meanings keep their person
    expect(withSynonyms([{ partOfSpeech: 'Verb', text: 'we humiliate' }], synonyms).map((d) => d.text)).toEqual(['we humiliate', 'we debase', 'we shame', 'we demean', 'we discredit']);
  });
});

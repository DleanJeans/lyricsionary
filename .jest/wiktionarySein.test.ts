import { parseDefinitions, getShortGlosses } from '../src/utils/wiktionary';

const label = '<span class="usage-label-sense"></span> ';
const link = (t: string, h = t) => `<a rel="mw:WikiLink" href="/wiki/${h}" title="${t}">${t}</a>`;
const note = (t: string) => `<span class="use-with-mention">${t}</span>`;
const dativeNote =
  '<span>[</span><i>with</i><span> </span><span class="object-usage-tag">' + link('dative') + '</span><span> </span><small>‘someone’</small><span>]</span>';

// German "sein" as the REST API returns it for the German verb section (real page, abridged)
const sein = [
  label + note('forms the ' + link('present perfect') + ' and ' + link('past perfect') + ' tenses of certain verbs'),
  label + note('As a ' + link('copulative') + ' ' + link('verb') + '<span typeof="mw:Entity">:</span>') + '\n<ol><li>' + label + 'to ' + link('be'),
  label + 'to ' + link('be'),
  label + note('Used to indicate dates, times of day, time periods, etc.') + ', ' + link('be'),
  label + note('Used to indicate temperatures in degrees') + ', ' + link('be'),
  label + link('there be', 'there_be'),
  label + note('translated with') + ' to ' + link('feel') + ' <span class="mention-gloss-paren">(</span><span class="mention-gloss">to experience a condition</span><span class="mention-gloss-paren">)</span> ' + dativeNote,
  label + note('translated with') + ' to ' + link('feel like') + ', to be ' + link('in the mood') + ' for <link rel="mw-deduplicated-inline-style" href="x">' + dativeNote,
  label + note('As an ' + link('intransitive') + ' ' + link('verb') + '<span typeof="mw:Entity">:</span>') + '\n<ol><li>to ' + link('exist') + ', ' + link('be') + ', be ' + link('alive'),
  'to ' + link('exist') + ', ' + link('be') + ', be ' + link('alive'),
  label + 'to have the next ' + link('turn'),
  label + 'to ' + link('be') + ' "<span class="Latn" lang="en">' + link('it') + '</span>"; to ' + link('be') + ' the ' + link('tagger') + ' in a game of ' + link('tag'),
];
const response = { de: [{ partOfSpeech: 'Verb', language: 'German', definitions: sein.map((definition) => ({ definition })) }] };

describe('sein', () => {
  it('suggests meanings, not italic usage notes', () => {
    const texts = parseDefinitions(response, 'German').map((d) => d.text);
    for (const bad of ['As a copulative verb:', 'Used to indicate dates', 'times of day', 'time periods', 'etc', 'translated with to feel', 'translated with to'])
      expect(texts).not.toContain(bad);
    expect(texts).toEqual(expect.arrayContaining(['feel like', 'in the mood', 'to exist', 'be alive', 'to have the next turn', 'there be']));
    expect(texts.some((t) => /\bit\b/.test(t))).toBe(true);
  });

  it('takes only the linked words of a "translated with" line', () => {
    expect(getShortGlosses(sein[7])).toEqual(['feel like', 'in the mood']);
  });
});

describe('quotations', () => {
  it("suggests only liberté's meanings, not the quotation after them", () => {
    const definition = `${link('liberty')}, ${link('freedom')}. 1688, Guy Miège, <i>The Great French Dictionary</i>. "Qu'y a-t-il de plus doux dans ce monde que la liberté? What is there sweeter in this world than liberty?"`;
    const response = { fr: [{ partOfSpeech: 'Noun', language: 'French', definitions: [{ definition }] }] };
    expect(parseDefinitions(response, 'French').map((d) => d.text)).toEqual(['liberty', 'freedom']);
  });

  it('cuts a quotation block by its markup', () => {
    const definition = `${link('liberty')}, ${link('freedom')}<div class="citation-whole">Guy Miège, The Great French Dictionary</div>`;
    const response = { fr: [{ partOfSpeech: 'Noun', language: 'French', definitions: [{ definition }] }] };
    expect(parseDefinitions(response, 'French').map((d) => d.text)).toEqual(['liberty', 'freedom']);
  });
});

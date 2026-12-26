import { getFormOfGloss, getFormOfLemma, getPlainFormOfLemma, getShortGlosses, pluralizeGloss, getWiktionaryDefinitions, isMissingPage, parseDefinitions, parseEntry, getSpellingOfLemma, soundAlikeForms, stripDefinitionHtml } from '../src/utils/wiktionary';

describe('isMissingPage', () => {
  it('detects a missing page', () => {
    expect(isMissingPage({ query: { pages: [{ ns: 0, title: 'brief', missing: true }] } })).toBe(true);
  });

  it('detects an invalid title', () => {
    expect(isMissingPage({ query: { pages: [{ title: '[x]', invalid: true }] } })).toBe(true);
  });

  it('accepts an existing page', () => {
    expect(isMissingPage({ query: { pages: [{ pageid: 123, ns: 0, title: 'Brief' }] } })).toBe(false);
  });

  it('does not treat a malformed response as missing', () => {
    expect(isMissingPage({})).toBe(false);
    expect(isMissingPage(null)).toBe(false);
  });
});

describe('stripDefinitionHtml', () => {
  it('strips links and decodes entities', () => {
    expect(stripDefinitionHtml('<a rel="mw:WikiLink" href="/wiki/love">love</a> &amp; <i>affection</i>&#160;')).toBe('love & affection');
  });

  it('drops nested sub-sense lists', () => {
    expect(stripDefinitionHtml('to <a>go</a><ol><li>to travel</li></ol>')).toBe('to go');
  });
});

describe('parseDefinitions', () => {
  const response = {
    de: [
      { partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: '<a>love</a>' }, { definition: '' }, { definition: 'love' }] },
      { partOfSpeech: 'Verb', language: 'German', definitions: [{ definition: 'to <i>love</i>' }] },
    ],
    en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'an English sense' }] }],
  };

  it('keeps only the requested language, without empty or duplicate senses', () => {
    expect(parseDefinitions(response, 'german')).toEqual([
      { partOfSpeech: 'Noun', text: 'love' },
      { partOfSpeech: 'Verb', text: 'to love' },
    ]);
  });

  it('returns nothing for a missing language or malformed response', () => {
    expect(parseDefinitions(response, 'French')).toEqual([]);
    expect(parseDefinitions(null, 'German')).toEqual([]);
  });
});

describe('getShortGlosses', () => {
  it("keeps only the linked words, as in gehören's real definitions", () => {
    const style = '<style data-mw-deduplicate="TemplateStyles:r90144471">.mw-parser-output .object-usage-tag{font-style:italic}</style>';
    const gehoeren = [
      `to <a href="/wiki/belong">belong</a> to, be the <a href="/wiki/property">property</a> of ${style}<span>[</span><i>with</i><span> </span><span class="object-usage-tag"><a href="/wiki/dative">dative</a></span><span> </span><small>‘someone/something’</small><span>]</span>`,
      'to belong to, be a <a href="/wiki/part">part</a> of <link><span>[</span><i>with</i><span> </span><b class="Latn" lang="de"><a href="/wiki/zu">zu</a></b><span> </span><small>‘something’</small><span>]</span>',
      '<span class="usage-label-sense"></span> to be <a href="/wiki/proper">proper</a>',
      '<span class="usage-label-sense"></span> <a href="/wiki/ought">ought</a> to <a href="/wiki/be">be</a> <link><span>[</span><i>with</i><span> </span><span class="object-usage-tag"><a href="/wiki/past">past</a></span><span> </span><span class="object-usage-tag"><a href="/wiki/participle">participle</a></span><span>]</span>; <span class="use-with-mention">occasionally used to form a modal passive</span>',
    ];
    expect(gehoeren.flatMap(getShortGlosses)).toEqual(['belong', 'property', 'part', 'proper', 'ought to be']);
  });

  it("leaves out an italic usage note like halt's 'often untranslatable' and keeps every linked word after it", () => {
    const halt = '<span class="usage-label-sense" about="#mwt303" typeof="mw:Transclusion"></span> <span class="use-with-mention" about="#mwt304" typeof="mw:Transclusion">Indicating that something is generally known, or cannot be changed, or the like<span typeof="mw:Entity">;</span> often untranslatable</span>; <a rel="mw:WikiLink" href="/wiki/so" title="so">so</a>, <a rel="mw:WikiLink" href="/wiki/just" title="just">just</a>, <a rel="mw:WikiLink" href="/wiki/simply" title="simply">simply</a>, <a rel="mw:WikiLink" href="/wiki/indeed" title="indeed">indeed</a>, <a rel="mw:WikiLink" href="/wiki/well" title="well">well</a>';
    expect(getShortGlosses(halt)).toEqual(['so', 'just', 'simply', 'indeed', 'well']);
    // eben, doch and ja put the note after or between the linked words
    expect(getShortGlosses('<span class="usage-label-sense"></span> <a href="/wiki/just">just</a>, <a href="/wiki/simply">simply</a>, <span class="use-with-mention">indicating that something is generally known or cannot be changed, and is therefore to be accepted<span typeof="mw:Entity">;</span> often equivalent to a shrug</span>')).toEqual(['just', 'simply']);
    expect(getShortGlosses('<span class="use-with-mention">used for emphasis</span>; <a href="/wiki/really">really</a>; <a href="/wiki/just">just</a>')).toEqual(['really', 'just']);
    expect(getShortGlosses('<a href="/wiki/had_better">had better</a>; <span class="use-with-mention">used to reinforce an imperative or other order with an implied threat, especially by an authority figure</span>.')).toEqual(['had better']);
  });

  it('drops a generic "of a person" tail but keeps real phrases', () => {
    expect(getShortGlosses('leg of a person')).toEqual(['leg']);
    expect(getShortGlosses('leg of a person or animal')).toEqual(['leg']);
    expect(getShortGlosses('leg of lamb')).toEqual(['leg of lamb']);
    expect(getShortGlosses('hand of the clock')).toEqual(['hand of the clock']);
  });

  it('drops bracketed glosses and parentheticals', () => {
    expect(getShortGlosses('<a>always</a> <span class="gloss-brac">(</span><span class="gloss-content">at all times, without exception</span><span class="gloss-brac">)</span>')).toEqual(['always']);
    expect(getShortGlosses('always (at all times, without exception)')).toEqual(['always']);
    expect(getShortGlosses('<a href="/wiki/always">always</a> <span class="ib-brac qualifier-brac">(</span><span class="ib-content qualifier-content">at all times</span><span class="ib-brac qualifier-brac">)</span>')).toEqual(['always']);
  });

  it('drops glosses with links inside them', () => {
    expect(getShortGlosses('<a>landlord</a> <span class="gloss-brac">(</span><span class="gloss-content">he who <a>rents</a>, <a>lets</a></span><span class="gloss-brac">)</span>')).toEqual(['landlord']);
    expect(getShortGlosses('<a>landlord</a>, <a>lessor</a> <span class="gloss-content">he who <span><a>rents</a></span>, <a>lets</a></span>')).toEqual(['landlord', 'lessor']);
  });

  it('skips the first word of a longer explanation', () => {
    expect(getShortGlosses('<a>Affectionate</a>, <a>benevolent</a> <a>concern</a> or <a>care</a> for other <a>people</a> or <a>beings</a>, and for their <a>well-being</a>.')).toEqual([]);
    expect(getShortGlosses('used to <a>emphasize</a> another adverb of time, which itself is stressed')).toEqual([]);
  });

  it('splits synonyms and skips long explanations', () => {
    expect(getShortGlosses('very often; all the time; constantly')).toEqual(['very often', 'all the time', 'constantly']);
    expect(getShortGlosses('always, ever')).toEqual(['always', 'ever']);
    expect(getShortGlosses('<a>tax adviser</a> / <a>tax advisor</a>, <a>tax consultant</a>, <a>tax counsel</a>, <a>tax preparer</a>')).toEqual([
      'tax adviser',
      'tax advisor',
      'tax consultant',
      'tax counsel',
      'tax preparer',
    ]);
    expect(getShortGlosses('and/or')).toEqual(['and/or']);
    expect(getShortGlosses('to a greater degree over time, more and more')).toEqual([]);
    expect(getShortGlosses('used to emphasize another adverb of time, which itself is stressed')).toEqual([]);
  });
});

describe('parseDefinitions suggestions', () => {
  it('prefers short glosses, e.g. for immer', () => {
    const response = {
      de: [{ partOfSpeech: 'Adverb', language: 'German', definitions: [
        { definition: 'always (at all times, without exception)' },
        { definition: 'very often; all the time; constantly' },
        { definition: 'every time; whenever some precondition is given' },
        { definition: 'used to emphasize another adverb of time, which itself is stressed' },
      ] }],
    };
    expect(parseDefinitions(response, 'German').map((d) => d.text)).toEqual(['always', 'very often', 'all the time', 'constantly', 'every time']);
  });

  it('falls back to full definitions when there are no short glosses', () => {
    const response = { de: [{ partOfSpeech: 'Particle', language: 'German', definitions: [{ definition: 'used to emphasize another adverb of time, which itself is stressed' }] }] };
    expect(parseDefinitions(response, 'German').map((d) => d.text)).toEqual(['used to emphasize another adverb of time, which itself is stressed']);
  });
});

// Definition HTML as returned by en.wiktionary.org/api/rest_v1/page/definition/<word> (2026-10-21)
const IMMER = [
  '<a rel="mw:WikiLink" href="/wiki/always" title="always">always</a>\n<ol><li>at all times without exception',
  'at all times without exception',
  'very often; all the time; <a rel="mw:WikiLink" href="/wiki/constantly" title="constantly">constantly</a>',
  'every time; whenever some precondition is given',
  '<span class="usage-label-sense" about="#mwt82" typeof="mw:Transclusion"></span> to a greater degree over time, <a rel="mw:WikiLink" href="/wiki/more_and_more" title="more and more">more and more</a>',
  '<span class="usage-label-sense" about="#mwt84" typeof="mw:Transclusion"></span> <span class="use-with-mention" about="#mwt85" typeof="mw:Transclusion">used to emphasize another adverb of time, which itself is stressed</span>',
];
const VERMIETER =
  '<a rel="mw:WikiLink" href="/wiki/landlord" title="landlord">landlord</a> <span class="mention-gloss-paren" about="#mwt11" typeof="mw:Transclusion">(</span><span class="mention-gloss" about="#mwt11">he who <a rel="mw:WikiLink" href="/wiki/rent#English" title="rent">rents</a>, <a rel="mw:WikiLink" href="/wiki/let#English" title="let">lets</a></span><span class="mention-gloss-paren" about="#mwt11">)</span>';
const GEFUEHLE =
  '<span class="form-of-definition use-with-mention" about="#mwt7" typeof="mw:Transclusion"><span class="inflection-of-conjoined"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#nominative_case" title="Appendix:Glossary">nominative</a><span class="inflection-of-sep">/</span><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#accusative_case" title="Appendix:Glossary">accusative</a><span class="inflection-of-sep">/</span><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#genitive_case" title="Appendix:Glossary">genitive</a></span> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#plural_number" title="Appendix:Glossary">plural</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/Gefühl#German" title="Gefühl">Gefühl</a></i></span></span> "<a rel="mw:WikiLink" href="/wiki/feelings" title="feelings">feelings</a>"';
const MICH =
  '<span class="form-of-definition use-with-mention" about="#mwt5" typeof="mw:Transclusion"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#accusative_case" title="Appendix:Glossary">accusative</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/ich#German" title="ich">ich</a></i></span></span>: <a rel="mw:WikiLink" href="/wiki/me" title="me">me</a>';
const LOVE_LOFE =
  '<span class="form-of-definition use-with-mention" about="#mwt213" typeof="mw:Transclusion">Alternative form of <span class="form-of-definition-link"><i class="Latn mention" lang="en"><a rel="mw:WikiLink" href="/wiki/lofe#English:_verb" title="lofe">lofe</a></i> <span class="mention-gloss-paren annotation-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">to praise, sell</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren annotation-paren">)</span></span></span>.';
const LOVE_HEART =
  '<span class="usage-label-sense"></span> <span class="form-of-definition use-with-mention">Synonym of <span class="form-of-definition-link"><i class="Latn mention" lang="en"><a rel="mw:WikiLink" href="/wiki/heart#English:_show_approval_of_via_a_heart_symbol" title="heart">heart</a></i> <span class="mention-gloss-paren annotation-paren">(</span><span class="ann-pos">verb</span><span class="mention-gloss-paren annotation-paren">)</span></span></span>.';

const section = (language: string, partOfSpeech: string, definitions: string[]) => ({
  language,
  partOfSpeech,
  definitions: definitions.map((definition) => ({ definition })),
});
const texts = (response: unknown, language: string) => parseDefinitions(response, language).map((d) => d.text);

describe('real Wiktionary responses', () => {
  it('immer suggests always first', () => {
    expect(texts({ de: [section('German', 'Adverb', IMMER)] }, 'German')).toEqual([
      'always',
      'constantly',
      'every time',
    ]);
  });

  it('Vermieter suggests landlord, not its gloss', () => {
    expect(getFormOfGloss(VERMIETER)).toBeUndefined();
    expect(texts({ de: [section('German', 'Noun', [VERMIETER])] }, 'German')).toEqual(['landlord']);
  });

  it('ao suggests the gloss of both words it contracts', () => {
    const AO =
      '<span class="form-of-definition use-with-mention"><span class="form-of-definition-link">contraction of <i class="Latn mention" lang="pt"><a href="/wiki/a#Portuguese">a</a></i> <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">to</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span> + <i class="Latn mention" lang="pt"><a href="/wiki/o#Portuguese">o</a></i> <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">the</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span></span></span>';
    expect(getFormOfGloss(AO)).toBe('to the');
  });

  it('Gefühle suggests the gloss of its lemma', () => {
    expect(getFormOfGloss(GEFUEHLE)).toBe('feelings');
    expect(texts({ de: [section('German', 'Noun', [GEFUEHLE])] }, 'German')).toEqual(['feelings']);
  });

  it('does not take a usage note in parentheses for the gloss', () => {
    const auftritt =
      '<span class="form-of-definition use-with-mention"><a href="/wiki/Appendix:Glossary#third_person">third-person singular</a> present of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a href="/wiki/auftreten#German" title="auftreten">auftreten</a></i></span></span> (only in subordinate clauses)';
    expect(getFormOfGloss(auftritt)).toBeUndefined();
    expect(getFormOfGloss(MICH.replace(/$/, ' (only in poetry)'))).toBe('me');
  });

  it('reads the gloss after a form-of definition', () => {
    expect(getFormOfGloss(MICH)).toBe('me');
  });

  it('reads form-of gloss spans and skips form-of entries without one', () => {
    expect(getFormOfGloss(LOVE_LOFE)).toBe('to praise, sell');
    expect(getFormOfGloss(LOVE_HEART)).toBeUndefined();
    expect(texts({ en: [section('English', 'Verb', [LOVE_HEART, '', 'Nothing; no recompense. <!--see Hotten\'s Slang Dictionary 1873-->'])] }, 'English')).toEqual([
      'Nothing',
      'no recompense',
    ]);
  });
});

const FRAGT = [
  '<span class="form-of-definition use-with-mention" about="#mwt33" typeof="mw:Transclusion">inflection of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/fragen#German" title="fragen">fragen</a></i></span>:</span><span about="#mwt33">\n</span><ol about="#mwt33"><li><span class="form-of-definition use-with-mention"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#third_person" title="Appendix:Glossary">third-person</a> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#singular_number" title="Appendix:Glossary">singular</a> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#present_tense" title="Appendix:Glossary">present</a></span></li></ol>',
  '<span class="form-of-definition use-with-mention"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#third_person" title="Appendix:Glossary">third-person</a> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#singular_number" title="Appendix:Glossary">singular</a> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#present_tense" title="Appendix:Glossary">present</a></span>',
];
const STYLE = 'style';
const LINK = 'link';
// The real HTML's style and link tags, built here so they don't read as markup in patches
const FRAGEN = [
  `<span class="usage-label-sense" about="#mwt26" typeof="mw:Transclusion"></span> to <a rel="mw:WikiLink" href="/wiki/ask" title="ask">ask</a> ${'<' + STYLE} data-mw-deduplicate="TemplateStyles:r90144471" typeof="mw:Extension/templatestyles mw:Transclusion" about="#mwt27">.mw-parser-output .object-usage-tag{font-style:italic}.mw-parser-output .deprecated{color:var(--wikt-palette-grey-lime-8,olivedrab)}</${STYLE}><span about="#mwt27">[</span><i about="#mwt27">with</i><span about="#mwt27"> </span><span class="object-usage-tag" about="#mwt27"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#accusative_case" title="Appendix:Glossary">accusative</a></span><span about="#mwt27"> </span><small about="#mwt27">‘someone’</small><span about="#mwt27"> </span><i about="#mwt27">and</i><span about="#mwt27"> </span><span class="object-usage-tag" about="#mwt27"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#accusative_case" title="Appendix:Glossary">accusative</a></span><span about="#mwt27"> </span><small about="#mwt27">‘something’</small><span about="#mwt27">]</span>`,
  `<span class="usage-label-sense" about="#mwt30" typeof="mw:Transclusion"></span> to <a rel="mw:WikiLink" href="/wiki/ask_for" title="ask for">ask for</a>, to <a rel="mw:WikiLink" href="/wiki/ask_after" title="ask after">ask after</a> ${'<' + LINK} rel="mw-deduplicated-inline-style" about="#mwt31" typeof="mw:Extension/templatestyles mw:Transclusion"><span about="#mwt31">[</span><i about="#mwt31">with</i><span about="#mwt31"> </span><b class="Latn" lang="de" about="#mwt31"><a rel="mw:WikiLink" href="/wiki/nach#German" title="nach">nach</a></b><span about="#mwt31"> </span><small about="#mwt31">‘someone/something’</small><span about="#mwt31">]</span>`,
  '<span class="usage-label-sense" about="#mwt33" typeof="mw:Transclusion"></span> to <a rel="mw:WikiLink" href="/wiki/wonder" title="wonder">wonder</a>',
];
const BLEIB =
  '<span class="form-of-definition use-with-mention" about="#mwt6" typeof="mw:Transclusion"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#singular_number" title="Appendix:Glossary">singular</a> <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#imperative_mood" title="Appendix:Glossary">imperative</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/bleiben#German" title="bleiben">bleiben</a></i></span></span>';

const LIEBER =
  '<span class="form-of-definition use-with-mention"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#comparative" title="Appendix:Glossary">comparative degree</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/gern#German" title="gern">gern</a></i></span></span>: <a rel="mw:WikiLink" href="/wiki/rather" title="rather">rather</a>, <a rel="mw:WikiLink" href="/wiki/better" title="better">better</a>, <a rel="mw:WikiLink" href="/wiki/by_preference" title="by preference">by preference</a>';
const LIEBER_GLOSS_SPAN =
  '<span class="form-of-definition use-with-mention">comparative degree of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a href="/wiki/gern#German" title="gern">gern</a></i> <span class="mention-gloss-paren annotation-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">rather, better, by preference</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren annotation-paren">)</span></span></span>';

describe('form-of glosses with several meanings', () => {
  it.each([LIEBER, LIEBER_GLOSS_SPAN])('splits lieber into one suggestion per meaning', (definition) => {
    expect(parseEntry({ de: [section('German', 'Adverb', [definition])] }, 'German').glosses.map((d) => d.text)).toEqual([
      'rather',
      'better',
      'by preference',
    ]);
  });
});

// meilleur's real definitions: the gloss follows the form-of span as plain text in brackets and quotes
const MEILLEUR_BETTER =
  '<span class="form-of-definition use-with-mention" about="#mwt17" typeof="mw:Transclusion"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#comparative" title="Appendix:Glossary">comparative degree</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a rel="mw:WikiLink" href="/wiki/bon#French" title="bon">bon</a></i></span></span><link rel="mw:PageProp/Category" href="./Category:French_comparative_adjectives#MEILLEUR" about="#mwt17"> ("<a rel="mw:WikiLink" href="/wiki/better" title="better">better</a>")';
const MEILLEUR_BEST =
  '<span class="usage-label-sense" about="#mwt21" typeof="mw:Transclusion"></span> <span class="form-of-definition use-with-mention" about="#mwt22" typeof="mw:Transclusion"><a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#superlative" title="Appendix:Glossary">superlative degree</a> of <span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a rel="mw:WikiLink" href="/wiki/bon#French" title="bon">bon</a></i></span></span><link rel="mw:PageProp/Category" href="./Category:French_superlative_adjectives#MEILLEUR" about="#mwt22"> ("<a rel="mw:WikiLink" href="/wiki/best" title="best">best</a>")';

describe('form-of glosses in brackets and quotes', () => {
  it('reads meilleur as better and best', () => {
    expect(getFormOfGloss(MEILLEUR_BETTER)).toBe('better');
    expect(getFormOfGloss(MEILLEUR_BEST)).toBe('best');
  });

  it.each([
    ['(“better”)', ['better']],
    ['“good”, “nice”', ['good', 'nice']],
    ['("good"; "fine")', ['good', 'fine']],
  ])('unquotes %s', (gloss, expected) => {
    const definition = `<span class="form-of-definition use-with-mention">comparative degree of <span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a href="/wiki/bon#French" title="bon">bon</a></i></span></span> ${gloss}`;
    expect(parseEntry({ fr: [section('French', 'Adjective', [definition])] }, 'French').glosses.map((d) => d.text)).toEqual(expected);
  });
});

describe('languages under another name on Wiktionary', () => {
  it('reads Croatian from the Serbo-Croatian section', () => {
    const response = { sh: [section('Serbo-Croatian', 'Noun', ['<a href="/wiki/love" title="love">love</a>'])] };
    expect(texts(response, 'Croatian')).toEqual(['love']);
    expect(texts(response, 'Serbo-Croatian')).toEqual(['love']);
  });
});

describe('alternative spellings', () => {
  const WIEVIEL = [
    '<span class="form-of-definition use-with-mention">Formerly <a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#standard" title="Appendix:Glossary">standard</a> spelling of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/wie_viel#German" title="wie viel">wie viel</a></i></span></span> which was deprecated in the spelling reform (<i>Rechtschreibreform</i>) of 1996.',
    'Formerly standard spelling of <i class="Latn mention" lang="de"><a href="/wiki/wie_viel#German" title="wie viel">wie viel</a></i> which was deprecated in the spelling reform (Rechtschreibreform) of 1996.',
    'Formerly standard spelling of wie viel which was deprecated in the spelling reform (Rechtschreibreform) of 1996.',
  ];
  it('follows wieviel to wie viel instead of suggesting the note', () => {
    for (const definition of WIEVIEL) {
      expect(getSpellingOfLemma(definition)).toBe('wie viel');
      expect(parseEntry({ de: [section('German', 'Adverb', [definition])] }, 'German')).toEqual({
        glosses: [],
        definitions: [],
        lemmas: ['wie viel'],
        lemmasWithoutGloss: ['wie viel'],
      });
    }
  });
  it('follows other alternative and obsolete spellings', () => {
    expect(getSpellingOfLemma('<i>Obsolete spelling of</i> <i class="mention"><a title="Fluss">Fluss</a></i>')).toBe('Fluss');
    expect(getSpellingOfLemma('Alternative form of <i class="mention"><a title="heute">heute</a></i>')).toBe('heute');
    expect(getSpellingOfLemma('dated spelling of daß')).toBe('daß');
  });
  it('leaves ordinary definitions alone', () => {
    expect(getSpellingOfLemma('the spelling of a word')).toBeUndefined();
    expect(getSpellingOfLemma('a form of government')).toBeUndefined();
    expect(getSpellingOfLemma('plural of Bein')).toBeUndefined();
  });
});

describe('inflected forms', () => {
  it('finds the base form and drops the grammar descriptions', () => {
    expect(getFormOfLemma(FRAGT[0])).toBe('fragen');
    expect(getFormOfLemma(BLEIB)).toBe('bleiben');
    expect(getFormOfLemma(FRAGT[1])).toBeUndefined();
    expect(parseEntry({ de: [section('German', 'Verb', FRAGT)] }, 'German')).toEqual({ glosses: [], definitions: [], lemmas: ['fragen'], lemmasWithoutGloss: ['fragen'] });
  });

  it('knows the base form of a form with its own meaning, e.g. Gefühle of Gefühl', () => {
    const definition = `<span class="form-of-definition use-with-mention">comparative degree of <span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a href="/wiki/bon#French" title="bon">bon</a></i></span></span> "better"`;
    const entry = parseEntry({ fr: [section('French', 'Adjective', [definition])] }, 'French');
    expect(entry.glosses.map((d) => d.text)).toEqual(['better']);
    expect(entry.lemmas).toEqual(['bon']);
  });

  it('reads fragen without its usage notes and styles', () => {
    expect(texts({ de: [section('German', 'Verb', FRAGEN)] }, 'German')).toEqual(['ask', 'ask for', 'ask after', 'wonder']);
  });

  it('follows a form of a form to its base form, like vidée -> vidé -> vider (real responses)', async () => {
    const glossary = (term: string, anchor: string) =>
      `<a rel="mw:WikiLink" href="/wiki/Appendix:Glossary#${anchor}" title="Appendix:Glossary">${term}</a>`;
    const link = (lemma: string) =>
      `<span class="form-of-definition-link"><i class="Latn mention" lang="fr"><a rel="mw:WikiLink" href="/wiki/${lemma}#French" title="${lemma}">${lemma}</a></i></span>`;
    const pages: Record<string, unknown> = {
      vidée: { fr: [section('French', 'Participle', [`<span class="form-of-definition use-with-mention" about="#mwt2" typeof="mw:Transclusion">${glossary('feminine', 'gender')} ${glossary('singular', 'singular_number')} of ${link('vidé')}</span>`])] },
      vidé: {
        fr: [section('French', 'Participle', [`<span class="form-of-definition use-with-mention" about="#mwt5" typeof="mw:Transclusion">${glossary('past', 'past_tense')} ${glossary('participle', 'participle')} of ${link('vider')}</span><link rel="mw:PageProp/Category" href="./Category:French_past_participles#VIDE" about="#mwt5">`])],
        other: [section('Louisiana Creole', 'Verb', ['to <a rel="mw:WikiLink" href="/wiki/empty" title="empty">empty</a>'])],
      },
      vider: {
        fr: [section('French', 'Verb', [
          'to <a rel="mw:WikiLink" href="/wiki/empty" title="empty">empty</a>, to empty out',
          'to <a rel="mw:WikiLink" href="/wiki/gut" title="gut">gut</a> (e.g. a fish)',
        ])],
        ia: [section('Interlingua', 'Verb', ['to see'])],
      },
    };
    const fetchMock = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop() ?? '')];
      return { ok: !!page, status: page ? 200 : 404, json: async () => page };
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      expect((await getWiktionaryDefinitions('vidée', 'French'))?.map((d) => d.text)).toEqual(['empty', 'gut']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('suggests the base form definitions for an inflected word', async () => {
    const pages: Record<string, unknown> = {
      fragt: { de: [section('German', 'Verb', FRAGT)] },
      fragen: { de: [section('German', 'Verb', FRAGEN)] },
    };
    const fetchMock = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop() ?? '')];
      return { ok: !!page, status: page ? 200 : 404, json: async () => page };
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      expect((await getWiktionaryDefinitions('fragt', 'German'))?.map((d) => d.text)).toEqual(['ask', 'ask for', 'ask after', 'wonder']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('plural forms', () => {
  it('suggests Beinen as legs from Bein = leg', async () => {
    const pages: Record<string, unknown> = {
      beinen: { de: [section('German', 'Noun', ['<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a href="/wiki/Bein#German" title="Bein">Bein</a></i></span>:</span><ol><li><span class="form-of-definition use-with-mention">dative plural</span></li></ol>'])] },
      bein: { de: [section('German', 'Noun', ['leg of a person', 'bone'])] },
    };
    const fetchMock = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop() ?? '').toLowerCase()];
      return { ok: !!page, status: page ? 200 : 404, json: async () => page };
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      expect((await getWiktionaryDefinitions('Beinen', 'German'))?.map((d) => d.text)).toEqual(['legs', 'bones']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
  it('pluralizes noun glosses', () => {
    expect(pluralizeGloss('leg')).toBe('legs');
    expect(pluralizeGloss('party')).toBe('parties');
    expect(pluralizeGloss('leg of lamb')).toBe('legs of lamb');
    expect(pluralizeGloss('to ask')).toBe('to ask');
  });
});

describe('a word with several etymologies', () => {
  const inflectionOf = (lemma: string, forms: string) =>
    `<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/${lemma}#German" title="${lemma}">${lemma}</a></i></span>:</span><ol><li><span class="form-of-definition use-with-mention">${forms}</span></li></ol>`;
  const pages: Record<string, unknown> = {
    // Etymology 1 is the adjective; 2 and 3 are forms of the verbs wissen and weißen
    weiß: {
      de: [
        section('German', 'Adjective', ['<a rel="mw:WikiLink" href="/wiki/white" title="white">white</a>']),
        section('German', 'Verb', [inflectionOf('wissen', 'first/third-person singular present')]),
        section('German', 'Verb', [inflectionOf('weißen', 'first/third-person singular present')]),
      ],
    },
    wissen: { de: [section('German', 'Verb', ['to <a href="/wiki/know" title="know">know</a> (a fact)', 'to be aware'])] },
    weißen: { de: [section('German', 'Verb', ['to <a href="/wiki/whiten" title="whiten">whiten</a>', 'to whitewash'])] },
  };
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop() ?? '')];
      return { ok: !!page, status: page ? 200 : 404, json: async () => page };
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('suggests every etymology, following the verb forms to their base forms', async () => {
    expect(await getWiktionaryDefinitions('weiß', 'German')).toEqual([
      { partOfSpeech: 'Adjective', text: 'white' },
      { partOfSpeech: 'Verb', text: 'know' },
      { partOfSpeech: 'Verb', text: 'to be aware' },
      { partOfSpeech: 'Verb', text: 'whiten' },
      { partOfSpeech: 'Verb', text: 'to whitewash' },
    ]);
  });
});

describe('a verb with many senses next to a form of an adjective', () => {
  const a = (w: string) => `<a rel="mw:WikiLink" href="/wiki/${w}" title="${w}">${w}</a>`;
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('keeps reichen\'s suffice and enough (real response)', async () => {
    const pages: Record<string, unknown> = {
      reichen: {
        de: [
          section('German', 'Verb', [
            `to ${a('reach')} (extend a certain distance)`,
            `to ${a('pass')}, to ${a('hand')}, to ${a('serve')}, to put within reach`,
            `to ${a('suffice')}, to be ${a('enough')}, to ${a('do')} (for a certain purpose)`,
          ]),
          section('German', 'Adjective', [
            '<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/reich#German" title="reich">reich</a></i></span>:</span><ol><li><span class="form-of-definition use-with-mention">strong dative plural</span></li></ol>',
          ]),
        ],
      },
      reich: {
        de: [
          section('German', 'Adjective', [a('rich'), a('wealthy'), 'abundant', 'plentiful', 'copious']),
          section('German', 'Noun', ['empire', 'realm', 'kingdom']),
        ],
      },
    };
    globalThis.fetch = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop() ?? '')];
      return { ok: !!page, status: page ? 200 : 404, json: async () => page };
    }) as unknown as typeof fetch;
    const texts = (await getWiktionaryDefinitions('reichen', 'German'))?.map((d) => d.text) ?? [];
    expect(texts).toEqual(expect.arrayContaining(['suffice', 'enough', 'do', 'rich', 'wealthy']));
    pages.reicht = {
      de: [section('German', 'Verb', ['<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link"><i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/reichen#German" title="reichen">reichen</a></i></span>:</span><ol><li>third-person singular present</li></ol>'])],
    };
    const viaForm = (await getWiktionaryDefinitions('reicht', 'German'))?.map((d) => d.text) ?? [];
    expect(viaForm).toEqual(expect.arrayContaining(['suffice', 'enough', 'do']));
  });
});

describe('soundAlikeForms', () => {
  it('drops a French silent ending', () => {
    expect(soundAlikeForms('rires', 'French')).toEqual(['rire']);
    expect(soundAlikeForms('choux', 'French')).toEqual(['chou']);
    expect(soundAlikeForms('parlent', 'French')).toEqual(['parle']);
  });

  it('leaves other languages and short words alone', () => {
    expect(soundAlikeForms('Herzen', 'German')).toEqual([]);
    expect(soundAlikeForms('os', 'French')).toEqual([]);
  });
});

describe('getPlainFormOfLemma', () => {
  it('finds the base form of a form-of line without form-of markup', () => {
    expect(getPlainFormOfLemma('zu-infinitive of <a rel="mw:WikiLink" href="/wiki/umdrehen#German" title="umdrehen">umdrehen</a>')).toBe('umdrehen');
    expect(getPlainFormOfLemma('zu-infinitive of umdrehen')).toBe('umdrehen');
    expect(getPlainFormOfLemma('past participle of <i><a title="aufhören">aufhören</a></i>.')).toBe('aufhören');
  });

  it('leaves ordinary definitions alone', () => {
    expect(getPlainFormOfLemma('a form of government')).toBeUndefined();
    expect(getPlainFormOfLemma('to turn around')).toBeUndefined();
    expect(getPlainFormOfLemma('piece of cake')).toBeUndefined();
  });

  it('uses the base form of a zu-infinitive instead of the zu-infinitive line', () => {
    const entry = parseEntry(
      { de: [{ language: 'German', partOfSpeech: 'Verb', definitions: [{ definition: 'zu-infinitive of <a title="umdrehen">umdrehen</a>' }] }] },
      'german',
    );
    expect(entry.definitions).toEqual([]);
    expect(entry.lemmasWithoutGloss).toEqual(['umdrehen']);
  });
});

describe('a form of a word with more meanings than the room kept for base forms', () => {
  const link = (t: string) => `<a rel="mw:WikiLink" href="/wiki/${t}" title="${t}">${t}</a>`;
  const form = '<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link"><a href="/wiki/clocher#French" title="clocher">clocher</a></span></span>';
  const fr = (sections: [string, string[]][]) => ({ fr: sections.map(([partOfSpeech, definitions]) =>
    ({ partOfSpeech, language: 'French', definitions: definitions.map((definition) => ({ definition })) })) });
  // The REST API's French sections for cloche and clocher, abridged
  const pages: Record<string, unknown> = {
    cloche: fr([['Noun', [link('bell'), `a ${link('clumsy')} person, an ${link('oaf')}`]], ['Adjective', [`${link('clumsy')}, ${link('stupid')}`]], ['Verb', [form]]]),
    clocher: fr([['Noun', [`${link('bell tower')}, ${link('steeple')}`]], ['Verb', [`to ${link('ring')} a ${link('bell')}`]],
      ['Verb', [`to ${link('limp')}`, `to ${link('wobble')}`, `to be ${link('wrong')}`]]]),
  };
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it("suggests cloche's own meanings and then all of clocher's", async () => {
    global.fetch = vi.fn(async (url: string) => {
      const page = pages[decodeURIComponent(url.split('/').pop()!)];
      return { status: page ? 200 : 404, ok: !!page, json: async () => page };
    }) as unknown as typeof fetch;
    const texts = (await getWiktionaryDefinitions('cloche', 'French'))!.map((d) => d.text);
    expect(texts).toEqual(['bell', 'clumsy', 'oaf', 'stupid', 'bell tower', 'steeple', 'ring a bell', 'limp', 'wobble', 'wrong']);
  });
});

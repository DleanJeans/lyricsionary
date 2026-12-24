import { readFileSync } from 'node:fs';
import { alignParagraphs, matchSentences } from '../src/utils/books/align';
import { besideChoices, besideMatches, besideText, markedPieces, pickKey, pickedText, refsOfText, spreadRanges, togglePicked, withContextTranslation } from '../src/utils/books/besideSentence';
import { findDefinitionHighlights } from '../src/utils/definitionHighlight';
import { isLookupSentence, readBesidePicks, type BesideLookup } from '../src/store/useBesideSentences';

// Word Details takes a book context's translation from the version beside it, with a sentence picker (LYR-237)

const de = [
  'Die Köchin der Frau Grubach, seiner Zimmervermieterin, die ihm jeden Tag gegen acht Uhr früh das Frühstück brachte, kam diesmal nicht.',
  'Das war noch niemals geschehen.',
];
const en = [
  'The cook who worked for Mrs Grubach, his landlady, brought him his breakfast every day at about eight.',
  'This time she did not come.',
  'That had never happened before.',
];

describe('matching sentences inside a paragraph pair', () => {
  it('pairs one to one when the counts and lengths line up', () => {
    expect(matchSentences(['Er schwieg lange.', 'Dann ging er.'], ['He said nothing for a long time.', 'Then he left.'], 1.1)).toEqual([[0], [1]]);
  });
  it('pairs a sentence with the two the version splits it into', () => {
    expect(matchSentences(de, en, 0.9)).toEqual([[0, 1], [2]]);
  });
  it('pairs two sentences with the one the version joins them into', () => {
    expect(matchSentences(en, de, 1.1)).toEqual([[0], [0], [1]]);
  });
  it('matches nothing where the lengths are far apart', () => {
    const long = 'Jemand mußte Josef K. verleumdet haben, denn ohne daß er etwas Böses getan hätte, wurde er eines Morgens verhaftet.';
    expect(matchSentences([long], ['No.'], 1)).toEqual([null]);
    expect(matchSentences([long], [], 1)).toEqual([null]);
  });
});

describe('the reader’s matches', () => {
  const paragraphs = [['Erster Satz hier.'], de];
  const beside = [['First sentence here.'], en];
  const rows = alignParagraphs(paragraphs, beside, 0.9);
  const matches = besideMatches(rows, paragraphs, beside, 0.9);
  it('gives each sentence the version’s sentences by place', () => {
    expect(matches.get(0)).toEqual([{ p: 0, s: 0 }]);
    expect(matches.get(1000)).toEqual([{ p: 1, s: 0 }, { p: 1, s: 1 }]);
    expect(besideText(matches.get(1000)!, beside)).toBe(`${en[0]} ${en[1]}`);
    expect(besideText(matches.get(1001)!, beside)).toBe(en[2]);
  });
  it('lists the paired paragraph and one before and after to pick from', () => {
    const more = [...beside, ['A third paragraph.'], ['A fourth.']];
    const rows4 = alignParagraphs([...paragraphs, ['Ein dritter Absatz.'], ['Ein vierter.']], more, 0.9);
    expect(besideChoices(rows4, 1, more).map((c) => c.paragraph)).toEqual([0, 1, 2]);
    expect(besideChoices(rows4, 0, more).map((c) => c.paragraph)).toEqual([0, 1]);
    expect(besideChoices(rows4, 1, [])).toEqual([]);
  });
});

describe('the sentence picker', () => {
  const choices = [
    { paragraph: 3, sentences: ['A.', 'B.'] },
    { paragraph: 4, sentences: ['C.', 'D.'] },
  ];
  it('adds the sentence next to the pick, across paragraphs, and starts again elsewhere', () => {
    expect(togglePicked([], { p: 3, s: 1 }, choices)).toEqual([{ p: 3, s: 1 }]);
    expect(togglePicked([{ p: 3, s: 1 }], { p: 4, s: 0 }, choices)).toEqual([{ p: 3, s: 1 }, { p: 4, s: 0 }]);
    expect(togglePicked([{ p: 3, s: 1 }], { p: 3, s: 0 }, choices)).toEqual([{ p: 3, s: 0 }, { p: 3, s: 1 }]);
    expect(togglePicked([{ p: 3, s: 0 }], { p: 4, s: 1 }, choices)).toEqual([{ p: 4, s: 1 }]);
  });
  it('lets go of an end, and a middle tap keeps only that one', () => {
    const run = [{ p: 3, s: 0 }, { p: 3, s: 1 }, { p: 4, s: 0 }];
    expect(togglePicked(run, { p: 4, s: 0 }, choices)).toEqual(run.slice(0, 2));
    expect(togglePicked(run, { p: 3, s: 0 }, choices)).toEqual(run.slice(1));
    expect(togglePicked(run, { p: 3, s: 1 }, choices)).toEqual([{ p: 3, s: 1 }]);
  });
  it('opens with the sentences the translation is made of ticked', () => {
    expect(refsOfText('B. C.', choices)).toEqual([{ p: 3, s: 1 }, { p: 4, s: 0 }]);
    expect(refsOfText('Something DeepL wrote.', choices)).toEqual([]);
    expect(pickedText([{ p: 3, s: 1 }, { p: 4, s: 0 }], choices)).toBe('B. C.');
  });
});

describe('keeping a pick', () => {
  const at = { chapter: 2, paragraph: 1, sentence: 0 };
  it('keys it by book, version and place', () => {
    expect(pickKey('b1', 'v1', at)).toBe('b1>v1@2.1.0');
    expect(readBesidePicks('{"b1>v1@2.1.0":"Hi.","x":3}')).toEqual({ 'b1>v1@2.1.0': 'Hi.' });
    expect(readBesidePicks('nonsense')).toEqual({});
  });
  it('sets the translation of that book context only', () => {
    const contexts = [
      { context: 'Satz.', bookId: 'b1', bookAt: at, translation: 'Old.' },
      { context: 'Satz.', bookId: 'b1', bookAt: { ...at, sentence: 1 }, translation: 'Other.' },
      { context: 'Satz.', songId: 's1' },
    ];
    const next = withContextTranslation(contexts, { context: 'Satz.', bookId: 'b1', bookAt: at }, 'New.');
    expect(next.map((c) => c.translation)).toEqual(['New.', 'Other.', undefined]);
    expect(withContextTranslation(next, { context: 'Satz.', bookId: 'b1', bookAt: at }, 'New.')).toBe(next);
  });
  it('shows the picker only for the tapped sentence of that book', () => {
    const lookup: BesideLookup = { bookId: 'b1', versionId: 'v1', versionTitle: 'The Trial', versionFlag: '🇬🇧', at, sentence: 'Satz.', matched: [], choices: [] };
    expect(isLookupSentence(lookup, 'b1', at, 'Satz.')).toBe(true);
    expect(isLookupSentence(lookup, 'b1', { ...at, sentence: 1 }, 'Satz.')).toBe(false);
    expect(isLookupSentence(lookup, 'b2', at, 'Satz.')).toBe(false);
    expect(isLookupSentence(null, 'b1', at, 'Satz.')).toBe(false);
  });
});

describe('marking the selected word’s meaning in the version', () => {
  const beside = [['First sentence here.'], en];
  const refs = [{ p: 1, s: 0 }, { p: 1, s: 1 }];
  it('puts a range found in the joined sentences back on each sentence', () => {
    const text = besideText(refs, beside);
    const ranges = findDefinitionHighlights(text, [['cook']])!;
    expect(spreadRanges(refs, beside, ranges)).toEqual(new Map([['1.0', [[4, 8]]]]));
    const inSecond = findDefinitionHighlights(text, [['come']])!;
    expect(spreadRanges(refs, beside, inSecond)).toEqual(new Map([['1.1', [[22, 26]]]]));
  });
  it('cuts a sentence into plain and marked pieces', () => {
    expect(markedPieces('The cook came.', [[4, 8]])).toEqual([
      { text: 'The ', marked: false },
      { text: 'cook', marked: true },
      { text: ' came.', marked: false },
    ]);
    expect(markedPieces('Plain.', undefined)).toEqual([{ text: 'Plain.', marked: false }]);
  });
});

describe('wiring', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  it('passes the match or pick to Word Details and the word sheet, and offers Pick sentence', () => {
    const reader = read('src/screens/ReadScreen.tsx');
    expect(reader).toContain('besideMatches(matchRows, paragraphs, besideParagraphs, ratio)');
    expect(reader).toContain('setBesideLookup({');
    // The selected word's meaning and, on web, the hovered sentence's match are lit on the version's side
    expect(reader).toContain('spreadRanges(refs, besideParagraphs, ranges)');
    expect(reader).toContain('lineBlockHover((on) => setHoveredLine(');
    expect(reader).toContain('versionSentence(p, s, lead)');
    const list = read('src/components/WordSenseList.tsx');
    expect(list).toContain('onPickSentence={beside ?');
    expect(list).toContain('<BesideSentencePicker');
  });
});

describe('syncing picks between devices', () => {
  it('syncs the picks key and keeps both devices’ picks when both changed', async () => {
    const { SYNCED_KEYS, mergeRecord } = await import('../src/services/sync/records');
    expect(SYNCED_KEYS).toContain('beside_sentence_picks');
    const merged = mergeRecord(
      { kind: 'key', id: 'beside_sentence_picks', data: JSON.stringify({ 'b>v@0.0.0': 'Mine.', 'b>v@0.0.1': 'Both, mine.' }) },
      { kind: 'key', id: 'beside_sentence_picks', data: JSON.stringify({ 'b>v@0.1.0': 'Web.', 'b>v@0.0.1': 'Both, web.' }) },
    );
    expect(JSON.parse(merged.data!)).toEqual({ 'b>v@0.0.0': 'Mine.', 'b>v@0.1.0': 'Web.', 'b>v@0.0.1': 'Both, mine.' });
    const sync = readFileSync('src/services/sync/cloudSync.ts', 'utf8');
    expect(sync).toContain('useBesideSentences.getState().reload()');
  });
});

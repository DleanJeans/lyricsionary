import type { WordEntry } from '../src/types';
import { setSpeakingOff } from '../src/utils/skills';
import { builtFromWords, compareTranslating, linkLabel, linkUrl, newWordsToSave, splitSentences, writeLines } from '../src/utils/writeCompare';
import { writeGains } from '../src/utils/writePoints';

// LYR-190: Write's Translate tab, foreign text from anywhere put into your own language
const FOREIGN = 'Ich habe gestern im Garten gearbeitet und bin jetzt völlig erschöpft.';
const DEEPL = 'I worked in the garden yesterday and now I am completely exhausted.';
const MINE = 'Yesterday I worked in the garden and now I am tired';
// Mine put back into German by DeepL
const BACK = 'Gestern habe ich im Garten gearbeitet und jetzt bin ich müde';

const statuses = (tokens: { word: boolean; text: string; status?: string }[]) =>
  Object.fromEntries(tokens.filter((t) => t.word).map((t) => [t.text, t.status]));

beforeEach(() => setSpeakingOff([]));

describe('splitSentences', () => {
  it('puts each sentence of pasted text on its own line, keeping line breaks', () => {
    expect(splitSentences('Es regnet. Kommst du? Ja!\nNein')).toBe('Es regnet.\nKommst du?\nJa!\nNein');
  });
  it('lets the sentences pair up with DeepL lines', () => {
    expect(writeLines(splitSentences('Es regnet. Kommst du?'), 'It is raining.\nAre you coming?')).toEqual([
      { source: 'Es regnet.', translation: 'It is raining.' },
      { source: 'Kommst du?', translation: 'Are you coming?' },
    ]);
  });
});

describe('compareTranslating', () => {
  it('marks the foreign words yours carried back over, and misses the rest', () => {
    const r = compareTranslating(FOREIGN, MINE, DEEPL, BACK);
    expect(r.foreign).toBe(true);
    const s = statuses(r.translation);
    expect(s.Garten).toBe('right');
    expect(s.gestern).toBe('right');
    expect(s['völlig']).toBe('missed');
    expect(s['erschöpft']).toBe('missed');
    expect(r.total).toBe(11);
    expect(r.points).toBe(r.right + r.close / 2);
    expect(r.right + r.close + r.missed + r.hinted).toBe(r.total);
  });

  it('counts every word when yours means the same as DeepL', () => {
    const r = compareTranslating('Es regnet schon wieder.', "It's raining again", 'It is raining again.', 'Es regnet wieder');
    expect(r.missed).toBe(0);
    expect(r.points).toBe(r.total);
  });

  it('takes a point for each hint', () => {
    const plain = compareTranslating(FOREIGN, MINE, DEEPL, BACK);
    const hinted = compareTranslating(FOREIGN, MINE, DEEPL, BACK, { hints: ['completely'] });
    expect(hinted.hinted).toBe(1);
    expect(hinted.points).toBe(plain.points - 1);
  });

  it('compares with DeepL word by word when there is no way back', () => {
    const r = compareTranslating(FOREIGN, MINE, DEEPL, null);
    expect(r.foreign).toBe(false);
    expect(statuses(r.translation).garden).toBe('right');
  });

  it('gives Meaning, not Writing, to saved foreign words understood', () => {
    const garten = { id: 'g', word: 'Garten', language: 'German', pronunciation: 'x', contexts: [], lastLookedUp: 0, audio: [{}], skillCarry: {} } as unknown as WordEntry;
    const gains = writeGains([garten], compareTranslating(FOREIGN, MINE, DEEPL, BACK), 'German', Date.now());
    expect(gains).toHaveLength(1);
    expect(gains[0].skills.map((s) => s.skill)).toEqual(['meaning']);
    expect(builtFromWords(compareTranslating(FOREIGN, MINE, DEEPL, BACK)).foreign).toBe(true);
  });
});

describe('newWordsToSave', () => {
  it('lists the missed words not saved yet, once each', () => {
    const r = compareTranslating(FOREIGN, MINE, DEEPL, BACK);
    expect(newWordsToSave(r, (w) => w === 'völlig')).toEqual(['erschöpft']);
    expect(newWordsToSave(compareTranslating(FOREIGN, MINE, DEEPL, null), () => false)).toEqual([]);
  });
});

describe('links', () => {
  it('shows the site and opens with a scheme', () => {
    expect(linkLabel('https://www.reddit.com/r/de/comments/1')).toBe('reddit.com');
    expect(linkLabel('spiegel.de/x')).toBe('spiegel.de');
    expect(linkUrl('spiegel.de/x')).toBe('https://spiegel.de/x');
    expect(linkUrl('http://a.b')).toBe('http://a.b');
  });
});

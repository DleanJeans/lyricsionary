import type { WordEntry } from '../src/types';
import { ankiDeckName, ankiFileName, ankiLanguages, ankiMeaning, ankiWords, boldWord, buildAnkiExport } from '../src/utils/ankiExport';

const word = (over: Partial<WordEntry>): WordEntry => ({
  id: 'w1',
  word: 'vouloir',
  language: 'French',
  pronunciation: '/vu.lwaʁ/',
  contexts: [],
  lastLookedUp: 0,
  ...over,
});

const vouloir = word({
  emoji: '🙏',
  masteryLevel: 'Recognized',
  forms: ['veux'],
  contexts: [{ context: 'Je veux danser toute la nuit', definition: 'to want', translation: 'I want to dance all night', songName: 'Danser Ce Soir' }],
});
const haus = word({ id: 'w2', word: 'Haus', language: 'de', pronunciation: '/haʊ̯s/', contexts: [{ context: 'Mein Haus', definition: 'house' }] });
const known = word({ id: 'w3', word: 'oui', masteryLevel: 'Known', contexts: [{ context: 'oui', definition: 'yes' }] });

const all = { languages: ['french', 'german'], levels: ['Seen', 'Recognized', 'Recalled'] as const, reverse: false, lyricLine: true };

describe('Anki export (LYR-139)', () => {
  it('lists languages by name with counts, codes and names merged', () => {
    expect(ankiLanguages([vouloir, haus, known, word({ id: 'w4', language: 'fr' })])).toEqual([
      { key: 'french', name: 'French', count: 3 },
      { key: 'german', name: 'German', count: 1 },
    ]);
  });

  it('filters by language and level', () => {
    const levels = [...all.levels];
    expect(ankiWords([vouloir, haus, known], { languages: ['french'], levels }).map((w) => w.word)).toEqual(['vouloir']);
    expect(ankiWords([vouloir, haus, known], { languages: ['french'], levels: ['Known'] }).map((w) => w.word)).toEqual(['oui']);
  });

  it('writes Anki headers, one deck per language and a fixed guid per note', () => {
    const { text, words, cards } = buildAnkiExport([vouloir, haus, known], { ...all, levels: [...all.levels] });
    const lines = text.trim().split('\n');
    expect(lines.slice(0, 6)).toEqual(['#separator:tab', '#html:true', '#notetype:Basic', '#guid column:1', '#deck column:2', '#tags column:5']);
    expect(words).toBe(2);
    expect(cards).toBe(2);
    const cols = lines[6].split('\t');
    expect(cols[0]).toBe('"lyr-w1"');
    expect(cols[1]).toBe('"Lyricsionary::French"');
    expect(cols[2]).toBe('"vouloir"');
    expect(cols[3]).toContain('🙏 to want');
    expect(cols[3]).toContain('Je <b>veux</b> danser');
    expect(cols[3]).toContain('I want to dance all night');
    expect(cols[4]).toBe('"lyricsionary::Recognized song::Danser_Ce_Soir"');
    expect(lines[7]).toContain('"Lyricsionary::German"');
  });

  it('adds a meaning -> word card when asked, and leaves out the lyric line when off', () => {
    const { text, cards } = buildAnkiExport([vouloir], { ...all, levels: [...all.levels], reverse: true, lyricLine: false });
    expect(cards).toBe(2);
    const reverse = text.trim().split('\n')[7].split('\t');
    expect(reverse[0]).toBe('"lyr-w1-r"');
    expect(reverse[2]).toContain('🙏 to want');
    expect(reverse[2]).toContain('French');
    expect(reverse[3]).toContain('vouloir');
    expect(text).not.toContain('danser');
  });

  it('keeps tabs, quotes and HTML inside a field', () => {
    const tricky = word({ word: 'a"b', note: 'x\ty <z>' });
    const row = buildAnkiExport([tricky], { ...all, levels: ['Seen'] }).text.trim().split('\n')[6];
    expect(row.split('\t')).toHaveLength(5);
    expect(row).toContain('"a&quot;b"');
    expect(row).toContain('x y &lt;z&gt;');
  });

  it('bolds whole words only and joins up to three meanings', () => {
    expect(boldWord('Cette nuit, je nuis', ['nuit'])).toBe('Cette <b>nuit</b>, je nuis');
    expect(ankiMeaning(word({ contexts: [{ context: 'a', definition: 'one' }, { context: 'b', definition: 'two' }] }))).toBe('one; two');
    expect(ankiMeaning(word({ definitions: [{ text: 'from Wiktionary' }] }))).toBe('from Wiktionary');
    expect(ankiDeckName('es')).toBe('Lyricsionary::Spanish');
    expect(ankiFileName(new Date(2026, 11, 8))).toBe('lyricsionary-anki-2026-12-08.txt');
  });
});

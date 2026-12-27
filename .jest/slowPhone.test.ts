import { readFileSync } from 'node:fs';
import type { Song, WordEntry } from '../src/types';
import type { ParagraphPair } from '../src/utils/books/align';
import { rowPreloadsVersion, type RowPreloads } from '../src/utils/books/readRows';
import { keepSameLines } from '../src/utils/keepSameLines';
import { countGaps } from '../src/utils/lyricGaps';
import { availableTypes, askableSkillMask, askableTypes, setSpeakingOff, skillMask } from '../src/utils/skills';
import { textHasWord } from '../src/utils/textHasWord';
import { lineTranslation } from '../src/utils/wordOfTheDay';
import { buildLyricQuiz, isContractionPair, isDue } from '../src/utils/wordQuiz';

// LYR-515: work that took an older phone (Galaxy S20 FE) most of its time
const word = (id: string, text: string, extra: Partial<WordEntry> = {}): WordEntry =>
  ({ id, word: text, language: 'French', savedAt: 1, contexts: [{ context: `${text} ici`, definition: `meaning ${id}` }], ...extra }) as unknown as WordEntry;

describe('a word in a text', () => {
  it('is found as a word of its own, however it is written', () => {
    expect(textHasWord('J’ai vu la mer', "j'ai")).toBe(true);
    expect(textHasWord('J’ai vu la mer', 'ai')).toBe(true);
    expect(textHasWord('B-b-baby', 'baby')).toBe(true);
    expect(textHasWord("Devant l'océan", 'océan')).toBe(true);
    expect(textHasWord('Give up, baby', 'give up')).toBe(true);
    expect(textHasWord('(S)he said', 'she')).toBe(true);
  });

  it('is not found inside another word, so a short one leaves most lines as they were drawn', () => {
    expect(textHasWord('Der Himmel ist blau', 'la')).toBe(false);
    expect(textHasWord('Allein in der Wohnung', 'in')).toBe(true);
    expect(textHasWord('Meine Freundin', 'in')).toBe(false);
    expect(textHasWord('là-bas', 'la')).toBe(false);
  });

  it('is found anywhere in writing without spaces, and nowhere without letters', () => {
    expect(textHasWord('二人だけの空', '二人')).toBe(true);
    expect(textHasWord('ความรักของฉัน', 'รัก')).toBe(true);
    expect(textHasWord('anything', '...')).toBe(false);
  });
});

describe("the reader's looked up words", () => {
  const paragraphs = [['Le chat dort.'], ['Un chien aboie.']];
  const row = (p: number): ParagraphPair => ({ a: [p], b: [], lines: false });

  it('draw again only the rows they are in', () => {
    const rows = new WeakMap<ParagraphPair, RowPreloads>();
    const [first, second] = [row(0), row(1)];
    const batches: string[][] = [['avant']];
    const before = [first, second].map((r) => rowPreloadsVersion(rows, r, paragraphs, batches));
    batches.push(['chien', 'aboie']);
    expect(rowPreloadsVersion(rows, first, paragraphs, batches)).toBe(before[0]);
    expect(rowPreloadsVersion(rows, second, paragraphs, batches)).not.toBe(before[1]);
    // Asked again with nothing new, it stays the same
    expect(rowPreloadsVersion(rows, second, paragraphs, batches)).toBe(before[1] + 1);
  });

  it('are left out of what draws the whole page', () => {
    const source = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    const drawKey = source.slice(source.indexOf('const drawKey = useMemo('), source.indexOf('const rowSig = '));
    expect(drawKey).not.toContain('preload.version');
    expect(source).toMatch(/const cellsKey = useMemo\(\(\) => \(\{\}\), \[drawKey, drawnLookups, preload\.version,/);
  });
});

describe('quizzes are built without comparing every word with every other', () => {
  it('a contraction and its word are still never both options', () => {
    const words = [word('a', 'maison'), word('b', "b'soin"), word('c', 'besoin'), word('d', "p'tit"), word('e', 'petit'), word('f', 'soleil')];
    for (let i = 0; i < 40; i++) {
      const options = buildLyricQuiz({ entry: words[0], answer: 'meaning a' }, words)!.options;
      for (const a of options) for (const b of options) if (a !== b) expect(isContractionPair(a, b)).toBe(false);
    }
  });

  it('a big vocabulary takes a moment, not seconds', () => {
    const syllables = ['ba', 'ko', 'ri', 'tu', 'me', 'lo', 'sa', 'ne', 'vi', 'do'];
    const words = Array.from({ length: 4000 }, (_, i) => word(`w${i}`, [...String(i).padStart(4, '0')].map((d) => syllables[Number(d)]).join('')));
    const started = performance.now();
    expect(buildLyricQuiz({ entry: words[0], answer: 'meaning w0' }, words)!.options.length).toBeGreaterThan(2);
    // Each of the 8 million pairs was compared before, about 4 seconds on a computer
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('what a word can be asked is kept until something changes', () => {
  const now = new Date(2026, 5, 1, 12).getTime();
  const sameAsTypes = (w: WordEntry, at = now) => expect(askableSkillMask(w, at)).toBe(skillMask(askableTypes(w, at).map((t) => t.skills[0])));

  it('follows an answer, a new line, a refresh coming and Speaking switched off', () => {
    const fresh = word('a', 'maison', { pronunciation: '/mɛ.zɔ̃/' });
    sameAsTypes(fresh);
    const answered = { ...fresh, quizTypes: { meaning: { correct: true, at: now }, lyric: { correct: true, at: now }, 'lyric-blind': { correct: true, at: now } } } as WordEntry;
    sameAsTypes(answered);
    sameAsTypes(answered, now + 26 * 60 * 60 * 1000);
    sameAsTypes({ ...answered, contexts: [] } as WordEntry);
    const full = { ...fresh, skillCarry: { meaning: { hard: 4 }, writing: { hard: 4 }, speaking: { hard: 4 }, listening: { hard: 4 } }, quiz: { correct: 1, wrong: 0, lastAnsweredAt: 1 }, refresh: { next: now, step: 0 } } as unknown as WordEntry;
    sameAsTypes(full, now - 1000);
    expect(isDue(full, now - 1000)).toBe(false);
    sameAsTypes(full);
    expect(isDue(full, now)).toBe(true);
    const speaking = { ...fresh, skillCarry: { meaning: { hard: 4 } } } as unknown as WordEntry;
    const on = askableSkillMask(speaking, now);
    setSpeakingOff(['French']);
    expect(askableSkillMask(speaking, now)).not.toBe(on);
    expect(availableTypes(speaking).some((t) => t.needs.includes('speak'))).toBe(false);
    setSpeakingOff([]);
    expect(askableSkillMask(speaking, now)).toBe(on);
  });
});

describe('a song read once', () => {
  const song = {
    id: 's', originalLyrics: 'Bonjour\nLa mer\nbonjour', originalLanguages: ['French'],
    translations: [{ id: 't', language: 'English', lyrics: 'Hello\nThe sea\nHi' }],
  } as unknown as Song;

  it("gives a line's translation, the first of a repeated line's, and a changed one", () => {
    expect(lineTranslation(song, 'la mer')).toBe('The sea');
    expect(lineTranslation(song, 'BONJOUR')).toBe('Hello');
    expect(lineTranslation(song, 'La lune')).toBeNull();
    const changed = { ...song, translations: [{ ...song.translations[0], lyrics: 'Hello\nThe ocean\nHi' }] } as Song;
    expect(lineTranslation(changed, 'La mer')).toBe('The ocean');
  });

  it('asks about each of its words once when its gaps are counted', () => {
    const asked: string[] = [];
    countGaps('La mer, la mer et la mer', (w) => (asked.push(w), undefined));
    expect(asked).toEqual(['La', 'mer', 'la', 'et']);
  });
});

describe('the lines of an opened song', () => {
  const line = (original: string, text = `${original}!`) => ({ original, translations: [{ language: 'English', key: 'English', text, show: true }] });

  it('stay the ones drawn when worked out again the same, and only a changed one is new', () => {
    const before = [line('a'), line('b')];
    expect(keepSameLines(before, [line('a'), line('b')])).toBe(before);
    const changed = keepSameLines(before, [line('a'), line('b', 'other')]);
    expect(changed[0]).toBe(before[0]);
    expect(changed[1].translations[0].text).toBe('other');
    expect(keepSameLines(before, [line('a')])).toHaveLength(1);
  });

  it('are only drawn for their own song, so opening one does not draw the last one again first', () => {
    const source = readFileSync('src/screens/LearnScreen.tsx', 'utf8');
    expect(source).toContain('const computedLines = computed.songId === song?.id ? computed.lines : NO_LINES;');
    expect(source).toContain('return kept === before.lines ? before : { songId: song.id, lines: kept };');
  });
});

describe("Words' Saved list", () => {
  it('starts anew when a song opened elsewhere sets its language, rather than drawing all it had drawn again', () => {
    const source = readFileSync('src/screens/WordsScreen.tsx', 'utf8');
    expect(source).toMatch(/selectedLanguages\.join\(\) && !navigation\.isFocused\(\)/);
    expect(source).toMatch(/<GlassList\s+glass=\{glass\}\s+view="saved"\s+key=\{savedKey\}\s+data=\{stableSearchedWords\}/);
    expect(source).toContain('), [savedKey, stableSearchedWords,');
  });
});

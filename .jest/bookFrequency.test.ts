import { readFileSync } from 'node:fs';
import { chapterTexts, frequencyCounts } from '../src/utils/bookFrequency';
import { countWordOccurrences } from '../src/utils/wordFrequency';

describe('Book mode Top Seen (LYR-313)', () => {
  it('counts the chapters and sentences a word is in', () => {
    const chapters = chapterTexts(['French'], [
      { title: 'I', paragraphs: [['Le chat dort.', 'Le chien court.'], ['Le soir tombe.']] },
      { title: 'II', paragraphs: [['Le chat part.']] },
    ]);
    const list = countWordOccurrences(chapters);
    expect(list.find((w) => w.word.toLowerCase() === 'le')).toMatchObject({ songCount: 2, sentenceCount: 4 });
    expect(list.find((w) => w.word === 'chat')).toMatchObject({ songCount: 2, sentenceCount: 2 });
  });

  it('names them chapters and sentences in Book mode only', () => {
    expect(frequencyCounts({ songCount: 2, sentenceCount: 1 }, true)).toBe('2 chapters · 1 sentence');
    expect(frequencyCounts({ songCount: 1, sentenceCount: 2 })).toBe('1 song · 2 lines');
  });

  it('keeps the Top #n pills on the same list as Seen', () => {
    const src = readFileSync('src/components/WordStanding.tsx', 'utf8');
    expect(src.match(/useBookFrequencies\(booksSeen/g)).toHaveLength(2);
    expect(readFileSync('src/screens/WordsScreen.tsx', 'utf8')).toMatch(/renderFrequencyItem\(info, false, false, topColumns, booksMode\)/);
  });
});

import { frequencyCounts, snippetTexts } from '../src/utils/bookFrequency';
import { countWordOccurrences, mergeFrequencies } from '../src/utils/wordFrequency';
import { isTextSource, isWordOfSource, REVIEW_FILTERS, sourceReviewSetup, TEXT_SOURCES, wordsLineContext } from '../src/utils/textSource';
import type { TextSource, WordEntry } from '../src/types';

// LYR-494: All | Songs | Books | Snippets, for Review and Words

const word = (id: string, ...contexts: object[]): WordEntry =>
  ({ id, word: id, language: 'french', contexts: contexts.map((c) => ({ context: `a ${id} b`, definition: 'x', ...c })), createdAt: 0, updatedAt: 0 }) as unknown as WordEntry;

const song = word('chanson', { songId: 's1', songName: 'La chanson' });
const unnamed = word('sans', { songId: 's2', fromSong: true });
const book = word('livre', { bookId: 'b1', fromSong: true });
const snippet = word('mot', { bookId: 'snippet-n1', fromSong: true });
const both = word('deux', { bookId: 'snippet-n1' }, { bookId: 'b1' });
const nowhere = word('rien', {});
const words = [song, book, snippet, both, nowhere, unnamed];
const of = (source: TextSource) => words.filter((w) => isWordOfSource(w, source)).map((w) => w.id);

describe('text sources', () => {
  it('are All, Songs, Books and Snippets', () => {
    expect(TEXT_SOURCES.map((s) => s.label)).toEqual(['All', 'Songs', 'Books', 'Snippets']);
    expect(isTextSource('snippets')).toBe(true);
    expect(isTextSource('read')).toBe(false);
  });

  it('list Words by where a word was saved; Songs only those with a song as Source (LYR-532)', () => {
    expect(of('all')).toEqual(['chanson', 'livre', 'mot', 'deux', 'rien', 'sans']);
    expect(of('songs')).toEqual(['chanson']);
    expect(of('books')).toEqual(['livre', 'deux']);
    expect(of('snippets')).toEqual(['mot', 'deux']);
  });

  it('keep a review to the words of the source', () => {
    const asked = (source: TextSource) => words.filter(REVIEW_FILTERS[source] ?? (() => true)).map((w) => w.id);
    expect(asked('songs')).toEqual(['chanson', 'sans']);
    expect(asked('books')).toEqual(['livre', 'deux']);
    expect(asked('snippets')).toEqual(['mot', 'deux']);
    const setup = sourceReviewSetup('snippets', { words, songs: [], excludedLanguages: [] });
    expect(setup.source).toBe('snippets');
    expect(setup.wordsForLanguage('french').map((w) => w.id).sort()).toEqual(['deux', 'mot']);
    expect(sourceReviewSetup('all', { words, songs: [], excludedLanguages: [] }).dueTotals).toEqual({ french: 6 });
  });

  it("show a card's line from the picked source first, and for All the first with a line", () => {
    const contexts = [{ context: '', songId: 's' }, { context: 'book', bookId: 'b' }, { context: 'song', songId: 's', songName: 'S' }, { context: 'snip', bookId: 'snippet-n' }] as any;
    expect(wordsLineContext(contexts, 'all')?.context).toBe('book');
    expect(wordsLineContext(contexts, 'songs')?.context).toBe('song');
    expect(wordsLineContext(contexts, 'books')?.context).toBe('book');
    expect(wordsLineContext(contexts, 'snippets')?.context).toBe('snip');
  });
});

describe('Seen over every text', () => {
  const songs = countWordOccurrences([{ originalLyrics: 'le chat\nle chien', originalLanguages: ['French'] }]);
  const chapters = countWordOccurrences([{ originalLyrics: 'chat noir', originalLanguages: ['fr'] }]);
  const snippets = countWordOccurrences(snippetTexts([{ id: 'n', text: 'Le chat !\nchat', language: 'French' } as any]));

  it('counts snippets as texts and lines', () => {
    expect(snippets.find((w) => w.word.toLowerCase() === 'chat')).toMatchObject({ songCount: 1, sentenceCount: 2 });
  });

  it('adds the three up per word and ranks them again', () => {
    const all = mergeFrequencies([songs, chapters, snippets]);
    expect(all[0]).toMatchObject({ word: 'chat', count: 4, songCount: 3, sentenceCount: 4 });
    expect(all.filter((w) => w.word.toLowerCase() === 'le')).toHaveLength(1);
    expect(all.map((w) => w.count)).toEqual([...all.map((w) => w.count)].sort((a, b) => b - a));
    // The lists merged are left as they were
    expect(songs.find((w) => w.word === 'chat')!.songCount).toBe(1);
  });

  it('names what was counted', () => {
    const item = { songCount: 2, sentenceCount: 1 };
    expect(frequencyCounts(item, 'all')).toBe('2 texts · 1 line');
    expect(frequencyCounts(item, 'snippets')).toBe('2 texts · 1 line');
    expect(frequencyCounts(item, 'books')).toBe('2 chapters · 1 sentence');
    expect(frequencyCounts(item)).toBe('2 songs · 1 line');
  });
});

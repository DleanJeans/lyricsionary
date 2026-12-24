import { readFileSync } from 'fs';
import { isBookWord, isSongWord } from '../src/utils/bookReview';
import { reviewSourceOf } from '../src/navigation/reviewHost';
import type { WordEntry } from '../src/types';

vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));
vi.mock('../src/services/quizSongStatus', () => ({ resetQuizSongSkip: vi.fn(), setQuizSongStatus: vi.fn() }));

const word = (...contexts: object[]) => ({ contexts }) as unknown as WordEntry;

describe("Review's All | Songs | Books (LYR-327)", () => {
  it('has All first', () => {
    const source = readFileSync('src/components/ReviewSourceSwitch.tsx', 'utf8');
    expect(source).toContain("options={[{ key: 'all', label: 'All', icon: 'layers-outline' }, ...SOURCE_OPTIONS]}");
  });

  it('tells song words from book words; a word from both counts in both', () => {
    const song = { songId: 's', fromSong: true };
    const book = { bookId: 'b', fromSong: true };
    expect([isSongWord(word(song)), isBookWord(word(song))]).toEqual([true, false]);
    expect([isSongWord(word(book)), isBookWord(word(book))]).toEqual([false, true]);
    expect([isSongWord(word(song, book)), isBookWord(word(song, book))]).toEqual([true, true]);
    expect(isSongWord(word({}))).toBe(false);
  });

  it('shows All for a review of every word, Songs for a song\'s own', () => {
    expect(reviewSourceOf({})).toBe('all');
    expect(reviewSourceOf({ scope: 'song' })).toBe('songs');
    expect(reviewSourceOf({ source: 'books' })).toBe('books');
  });

  it('has no "Include words from Songs" box', () => {
    expect(readFileSync('src/components/ReviewSession.tsx', 'utf8')).not.toContain('Include words from Songs');
  });
});

describe('the review beside an open song (LYR-327)', () => {
  it('keeps to the words of the tab picked, as the no-song pane does', () => {
    const learn = readFileSync('src/screens/LearnScreen.tsx', 'utf8');
    expect(learn).toContain('review={hostedReview}');
    const pane = readFileSync('src/components/HostedReviewPane.tsx', 'utf8');
    expect(pane).toContain('wordFilter={review.wordFilter}');
    expect(pane).toContain('emptyText={EMPTY_TEXT[reviewSourceOf(review)]}');
  });
});

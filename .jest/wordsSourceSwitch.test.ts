import { isWordOfSource } from '../src/utils/wordsSource';
import type { WordEntry } from '../src/types';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const word = (contexts: { songId?: string; bookId?: string }[]) => ({ contexts } as unknown as WordEntry);

describe('Words Songs | Books switch (LYR-325)', () => {
  it('lists under Books only words saved from a book', () => {
    expect(isWordOfSource(word([{ bookId: 'b' }]), 'books')).toBe(true);
    expect(isWordOfSource(word([{ songId: 's' }]), 'books')).toBe(false);
    expect(isWordOfSource(word([]), 'books')).toBe(false);
  });

  it('lists under Songs the song words and words from no book', () => {
    expect(isWordOfSource(word([{ songId: 's' }]), 'songs')).toBe(true);
    expect(isWordOfSource(word([]), 'songs')).toBe(true);
    expect(isWordOfSource(word([{ bookId: 'b' }]), 'songs')).toBe(false);
    expect(isWordOfSource(word([{ bookId: 'b' }, { songId: 's' }]), 'songs')).toBe(true);
  });

  it('keeps a language pick per mode, beside the language menu', () => {
    const screen: string = readFileSync(join(__dirname, '..', 'src/screens/WordsScreen.tsx'), 'utf8');
    expect(screen).toContain('@lyricsionary_words_languages_books');
    expect(screen).toContain('options={SOURCE_OPTIONS}');
  });
});

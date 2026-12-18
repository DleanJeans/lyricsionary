import { otherSongLines } from '../src/utils/reviewQuiz';

declare const require: (id: string) => any;
const { readFileSync } = require('fs');

// LYR-145: Word Details of a word that isn't saved yet (Words > Unsaved / Top) also lists "Also in your songs"
describe('Also in your songs for an unsaved word', () => {
  const songs: any[] = [
    { id: 'a', songName: 'A', originalLyrics: 'Ich bin hier', originalLanguages: ['German'], translations: [] },
    { id: 'b', songName: 'B', originalLyrics: 'Du bist nicht allein', originalLanguages: ['German'], translations: [] },
  ];

  it('finds the lines of a word that has no saved entry', () => {
    const entry: any = { word: 'bist', language: 'German', contexts: [] };
    expect(otherSongLines(entry, songs).map((l) => l.line)).toEqual(['Du bist nicht allein']);
  });

  it('the screen does not require a saved word for the section', () => {
    const src: string = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(src).toContain('useUnsavedContexts(existingWord?.word ?? (displayWord || undefined)');
    expect(src).not.toMatch(/\{existingWord && \(\s*<UnsavedContextCards/);
  });
});

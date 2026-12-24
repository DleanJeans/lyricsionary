import { otherSongLines } from '../src/utils/reviewQuiz';
import { savedContextsKey } from '../src/utils/lookupOpen';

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
    expect(src).toContain('useUnsavedContexts(detailsDrawn ? existingWord?.word ?? (displayWord || undefined) : undefined');
    expect(src).not.toMatch(/\{existingWord && \(\s*<UnsavedContextCards/);
  });
});

describe('the unsaved sentences are looked for again only when the saved lines change', () => {
  it('the key leaves out the meanings', () => {
    expect(savedContextsKey([{ songId: 'a', context: 'Ich bin hier', definition: 'am' } as any]))
      .toBe(savedContextsKey([{ songId: 'a', context: 'Ich bin hier', definition: 'am, I am' } as any]));
    expect(savedContextsKey([{ songId: 'a', context: 'Ich bin hier' } as any])).not.toBe(savedContextsKey([{ songId: 'b', context: 'Ich bin hier' } as any]));
  });
});

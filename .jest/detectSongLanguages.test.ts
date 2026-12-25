import { describe, expect, it } from 'vitest';
import { detectSongLanguages } from '../src/utils/detectSongLanguages';
import type { WordEntry } from '../src/types';

const saved = (language: string, list: string) =>
  list.split(' ').map((word) => ({ id: `${language}-${word}`, word, language, pronunciation: '', contexts: [], lastLookedUp: 0 }) as WordEntry);

const words = [
  ...saved('French', 'amour nuit rêve toujours coeur danser soleil me on son'),
  ...saved('German', 'liebe nacht traum immer herz tanzen sonne'),
];

describe('detectSongLanguages', () => {
  it('names the language of the saved words the lyrics have', () => {
    expect(detectSongLanguages("L'amour la nuit, un rêve\nToujours mon coeur veut danser", words)).toEqual(['French']);
  });

  it('names both languages of a mixed song, the main one first', () => {
    const lyrics = 'Amour nuit rêve toujours coeur danser soleil\nLiebe Nacht Traum immer Herz';
    expect(detectSongLanguages(lyrics, words)).toEqual(['French', 'German']);
  });

  it('leaves it empty when few of the words are saved', () => {
    expect(detectSongLanguages('Amour baby', words)).toEqual([]);
    expect(detectSongLanguages('Vesnianochka de ty zymuvala u sadochku na klenochku', words)).toEqual([]);
    expect(detectSongLanguages('', words)).toEqual([]);
  });

  it('goes by common words for an English song sharing spellings with saved French words', () => {
    const english = `Tell me where did you go on a day like this
My son I can see the silence in your face
And I know that you are still here with me
If you want it, I am the one for you`;
    expect(detectSongLanguages(english, words)).toEqual(['English']);
  });
});

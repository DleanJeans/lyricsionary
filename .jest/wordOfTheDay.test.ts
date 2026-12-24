import { highlightWord, lineTranslation, nextRotationIndex, wordOfTheDay, wordsOfTheDay } from '../src/utils/wordOfTheDay';
import type { Song, WordEntry } from '../src/types';

const word = (id: string, level: WordEntry['masteryLevel'], definition?: string): WordEntry => ({
  id,
  word: id,
  language: 'fr',
  pronunciation: '',
  lastLookedUp: 0,
  masteryLevel: level,
  contexts: definition ? [{ context: `line with ${id}`, definition, songId: 's1' }] : [],
});

describe('wordOfTheDay', () => {
  it('picks the same word all day, from words being learned', () => {
    const words = [word('a', 'Seen', 'one'), word('b', 'Known', 'two'), word('c', 'Recalled', 'three'), word('d', 'Seen')];
    const pick = wordOfTheDay(words, '2026-10-31');
    expect(pick && ['a', 'c']).toContain(pick!.entry.id);
    expect(wordOfTheDay([...words].reverse(), '2026-10-31')!.entry.id).toBe(pick!.entry.id);
    expect(pick!.context.context).toBe(`line with ${pick!.entry.id}`);
  });

  it('falls back to Known words, and to nothing without meanings', () => {
    expect(wordOfTheDay([word('b', 'Known', 'two')], '2026-10-31')!.entry.id).toBe('b');
    expect(wordOfTheDay([word('d', 'Seen')], '2026-10-31')).toBeNull();
  });
});

const song = (translations: Song['translations']): Song => ({
  id: 's',
  songName: 'In Der Zeit Verlieren',
  artistName: '',
  originalLyrics: "Willst du meine wahre Seele seh'n\nmusst du mit mir im Regen steh'n",
  translations,
  createdAt: 0,
  updatedAt: 0,
});

describe('highlightWord', () => {
  it('finds the word whatever its case', () => {
    expect(highlightWord("Willst du meine wahre Seele seh'n", ['willst'])).toEqual({
      before: '',
      word: 'Willst',
      after: " du meine wahre Seele seh'n",
    });
  });

  it('picks the saved occurrence', () => {
    expect(highlightWord('du und du', ['du'], 2)).toEqual({ before: 'du und ', word: 'du', after: '' });
  });

  it('falls back to a merged form, and to nothing', () => {
    expect(highlightWord('ich will dich', ['willst', 'will'])?.word).toBe('will');
    expect(highlightWord('ich bin', ['willst'])).toBeNull();
  });
});

describe('lineTranslation', () => {
  it('reads the line from each translation, leaving out Romanized', () => {
    const s = song([
      { language: 'English', lyrics: 'If you want to see my true soul\nyou must stand with me in the rain' },
      { language: 'Romanized', lyrics: "Willst du meine wahre Seele seh'n\nx" },
    ]);
    expect(lineTranslation(s, "Willst du meine wahre Seele seh'n")).toBe('If you want to see my true soul');
    expect(lineTranslation(s, "Willst du meine wahre Seele seh'n\nmusst du mit mir im Regen steh'n")).toBe(
      'If you want to see my true soul\nyou must stand with me in the rain'
    );
  });

  it('is null with no translation or an unknown line', () => {
    expect(lineTranslation(song([]), "Willst du meine wahre Seele seh'n")).toBeNull();
    expect(lineTranslation(song([{ language: 'English', lyrics: 'a\nb' }]), 'not in the song')).toBeNull();
  });
});

describe('wordsOfTheDay', () => {
  const inLanguage = (id: string, language: string): WordEntry => ({ ...word(id, 'Seen', 'meaning'), language });

  it('gives one word per language that is not excluded, in the order they appear', () => {
    const words = [inLanguage('a', 'French'), inLanguage('b', 'es'), inLanguage('c', 'fr'), inLanguage('d', 'German')];
    const picks = wordsOfTheDay(words, '2026-10-31', (l) => l === 'German');
    expect(picks.map((p) => p.language)).toEqual(['French', 'es']);
    expect(picks[0].pick.entry.id).toMatch(/^[ac]$/);
  });

  it('skips languages with no word that has a meaning', () => {
    const noMeaning: WordEntry = { ...word('x', 'Seen'), language: 'Korean' };
    expect(wordsOfTheDay([noMeaning], '2026-10-31', () => false)).toEqual([]);
  });

  it('loops the rotation back to the first language', () => {
    expect(nextRotationIndex(0, 3)).toBe(1);
    expect(nextRotationIndex(2, 3)).toBe(0);
    expect(nextRotationIndex(0, 0)).toBe(0);
  });
});

import { displayIpa } from '../src/utils/ipaList';

describe('displayIpa (IPA on the Word of the day card)', () => {
  it('shows the first IPA in slashes, keeps existing brackets, and is empty without one', () => {
    expect(displayIpa('bɔ̃ʒuʁ, bɔ̃ʒuʀ')).toBe('/bɔ̃ʒuʁ/');
    expect(displayIpa('[ˈfoːɡl̩]')).toBe('[ˈfoːɡl̩]');
    expect(displayIpa('')).toBe('');
    expect(displayIpa(undefined)).toBe('');
  });
});

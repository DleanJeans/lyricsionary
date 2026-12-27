import { describe, expect, it } from 'vitest';
import type { Song, WordEntry } from '../src/types';
import { countsFromCache, countsToCache, dayWordCards, saveTodayCache, todayCache } from '../src/utils/todayCache';
import { wordsOfTheDay } from '../src/utils/wordOfTheDay';

// LYR-534: the sidebar's streaks and words of the day are drawn from what they showed last time
describe('the Today tab kept from last time', () => {
  it('keeps the streak counts through a round trip', () => {
    const counts = new Map([['german', new Map([['2026-12-27', 4]])]]);
    expect(countsFromCache(JSON.parse(JSON.stringify(countsToCache(counts))))).toEqual(counts);
  });

  it("keeps all the word of the day's card shows, so it needs neither the words nor the songs", () => {
    const word = { id: 'a', word: 'Hund', language: 'German', pronunciation: '', contexts: [{ context: 'Der Hund rennt', definition: 'dog', songId: 's', translation: 'The dog runs' }] } as unknown as WordEntry;
    const song = { id: 's', songName: 'Lied' } as Song;
    const [card] = dayWordCards(wordsOfTheDay([word], '2026-12-27', () => false), [song]);
    expect(card).toMatchObject({ language: 'German', word: 'Hund', definition: 'dog', song: { id: 's', name: 'Lied' }, translation: 'The dog runs' });
  });

  it('is there at once after it is saved', () => {
    saveTodayCache({ counts: [['german', [['2026-12-27', 4]]]] });
    saveTodayCache({ cards: {} });
    expect(todayCache()).toEqual({ counts: [['german', [['2026-12-27', 4]]]], cards: {} });
  });
});

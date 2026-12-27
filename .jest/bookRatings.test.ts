import { readFileSync } from 'fs';
import { join } from 'path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setLevelList } from '../src/features/cefrlex/levels';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const text = 'maison chat chien pain eau lait porte table chaise livre rue';
const data = JSON.parse(readFileSync(join(__dirname, '../src/features/cefrlex/data/fr.json'), 'utf8'));

/** The module as a new start of the app has it */
async function start() {
  vi.resetModules();
  (await import('../src/features/cefrlex/levels')).setLevelList('french', data);
  return import('../src/features/cefrlex/bookRatings');
}

describe('saved book ratings', () => {
  beforeAll(() => setLevelList('french', data));

  it('keeps a rating over a restart, and only the one for the newest text', async () => {
    const first = await start();
    await first.loadBookRatings();
    await first.rateBook('b1:0:French', text, 'French');
    const rating = first.bookRating('b1:0:French');
    expect(rating).toBeTruthy();

    const next = await start();
    expect(next.bookRating('b1:0:French')).toBeUndefined();
    await next.loadBookRatings();
    expect(next.bookRating('b1:0:French')).toEqual(rating);

    await next.rateBook('b1:5:French', text, 'French');
    const saved = JSON.parse((await AsyncStorage.getItem('@lyricsionary_book_ratings'))!);
    expect(Object.keys(saved)).toEqual(['b1:5:French']);
  });

  it('is not worked out while the Books list is built out of sight', () => {
    const views = readFileSync(join(__dirname, '../src/features/cefrlex/views.tsx'), 'utf8');
    expect(views).toMatch(/if \(!focused\) return;\s+reading = reading\.then/);
  });
});

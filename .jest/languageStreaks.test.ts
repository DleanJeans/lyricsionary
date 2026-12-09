import { isHiddenStreaks, languageStreaks } from '../src/utils/languageStreaks';
import type { WordEntry } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 9, 20).getTime();
const word = (language: string, ...daysAgo: number[]) =>
  ({ id: `${language}${daysAgo.join()}`, word: 'x', language, history: daysAgo.map((d) => ({ at: now - d * DAY, kind: 'meaning', correct: true })) }) as unknown as WordEntry;

describe('languageStreaks', () => {
  it('counts days in a row per language, across its words, longest first', () => {
    const streaks = languageStreaks([word('fr', 0, 1), word('French', 2, 4), word('de', 1, 2, 3, 4)], now);
    expect(streaks).toEqual([
      { language: 'german', days: 4, today: false },
      { language: 'french', days: 3, today: true },
    ]);
  });

  it('counts a saved word, not a level picked by hand', () => {
    const saved = { id: 's', word: 'y', language: 'es', history: [{ at: now, saved: true, level: 'Seen' }] } as unknown as WordEntry;
    const leveled = { id: 'l', word: 'z', language: 'it', history: [{ at: now, level: 'Known' }] } as unknown as WordEntry;
    expect(languageStreaks([saved, leveled], now)).toEqual([{ language: 'spanish', days: 1, today: true }]);
  });

  it('drops broken streaks unless asked to keep every language', () => {
    expect(languageStreaks([word('ja', 3)], now)).toEqual([]);
    expect(languageStreaks([word('ja', 3)], now, true)).toEqual([{ language: 'japanese', days: 0, today: false }]);
  });

  it('checks the saved hidden list', () => {
    expect(isHiddenStreaks(['all', 'german'])).toBe(true);
    expect(isHiddenStreaks('german')).toBe(false);
  });
});

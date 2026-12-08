import { carryFromLevel } from '../src/utils/skills';
import type { WordEntry } from '../src/types';
import { dueCountsByLanguage } from '../src/utils/reviewQuiz';

const now = new Date(2026, 11, 8, 12).getTime();
let nextId = 0;
const word = (text: string, language: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id: String(++nextId),
  word: text,
  language,
  pronunciation: '',
  contexts: [{ context: `la ${text}`, definition: `${text} meaning`, songId: 's1' }],
  lastLookedUp: 0,
  ...extra,
});

describe('dueCountsByLanguage', () => {
  it('counts the words due now in each language, so the picker follows words answered on another device', () => {
    const fr = [word('amour', 'French'), word('coeur', 'French'), word('nuit', 'French')];
    const de = [word('Herz', 'German'), word('Nacht', 'German')];
    expect(dueCountsByLanguage([...fr, ...de], now)).toEqual({ French: 3, German: 2 });

    // Synced from the web: two French words answered to Known there are no longer due here
    const synced = [{ ...fr[0], skillCarry: carryFromLevel('Known') }, { ...fr[1], skillCarry: carryFromLevel('Known') }, fr[2], ...de];
    expect(dueCountsByLanguage(synced, now)).toEqual({ French: 1, German: 2 });
  });

  it('leaves out excluded languages and words with no meaning to ask', () => {
    const words = [word('amour', 'French'), word('Herz', 'German'), word('vide', 'French', { contexts: [] })];
    expect(dueCountsByLanguage(words, now, (l) => l === 'German')).toEqual({ French: 1 });
  });
});

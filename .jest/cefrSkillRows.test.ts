import { cefrByLanguage, cefrColor, CEFR_LEVELS } from '../src/utils/cefr';
import { afterTypeAnswer, setSpeakingOff } from '../src/utils/skills';

const start = new Date(2026, 11, 8, 10).getTime();
const word = (id: string, language: string): any => ({ id, language, text: id, pronunciation: 'x', contexts: [{ context: 'a b' }], audio: [{}] });

beforeEach(() => setSpeakingOff([]));

describe('cefrByLanguage skill rotation', () => {
  it('keeps the same language order for every skill and gives one row per language', () => {
    const words = [word('a', 'German'), word('b', 'French'), word('c', 'French')];
    const meaning = cefrByLanguage(words);
    for (const skill of ['listening', 'writing', 'speaking', 'average'] as const) {
      const rows = cefrByLanguage(words, undefined, undefined, skill);
      expect(rows.map((r) => r.language)).toEqual(meaning.map((r) => r.language));
      expect(rows.every((r) => r.skill === skill)).toBe(true);
    }
  });

  it('counts a skill by its own points', () => {
    let w = word('a', 'German');
    for (const id of ['meaning', 'lyric', 'meaning-listen']) w = { ...w, ...afterTypeAnswer(w, id, true, false, start) };
    const [meaning] = cefrByLanguage([w]);
    const [writing] = cefrByLanguage([w], undefined, undefined, 'writing');
    expect(meaning.mastered).toBeGreaterThanOrEqual(writing.mastered);
  });
});

describe('level pill colors', () => {
  it('uses hex colors that take an alpha suffix for the pill background', () => {
    for (const level of ['A0', ...CEFR_LEVELS]) expect(cefrColor(level)).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('shows A1 in gold and C1 in orange (LYR-533)', () => {
    expect(cefrColor('A1')).toBe('#d9ab26');
    expect(cefrColor('C1')).toBe('#e07a1f');
  });
});

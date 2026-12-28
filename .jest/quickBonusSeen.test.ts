import { reviewSnapshot } from '../src/utils/reviewProgress';
import { seenInLines, seenLinesOf } from '../src/utils/quickBonus';

const word = (word: string, language = 'de', forms?: string[]) => ({ word, language, forms });
const item = (line: string | undefined, language = 'de') => ({ line, entry: { id: line ?? 'none', language } });

describe('No Quick Bonus for a word an earlier quiz showed', () => {
  const seen = seenLinesOf([item('Der Hund läuft nach Haus'), item(undefined), item('the gift', 'en')]);

  it('finds the word, or a merged form of it, as a whole word in the same language', () => {
    expect(seenInLines(word('Hund'), seen)).toBe(true);
    expect(seenInLines(word('laufen', 'de', ['läuft']), seen)).toBe(true);
    expect(seenInLines(word('Hau'), seen)).toBe(false);
    expect(seenInLines(word('Gift'), seen)).toBe(false);
    expect(seenInLines(word('Katze'), seen)).toBe(false);
  });

  it('keeps the answered quizzes\u2019 lines across a reload, not the ones still to ask', () => {
    const tries = [item('eins'), item('zwei'), item('drei')];
    const first = reviewSnapshot(tries, [true], {}, 1);
    expect(first.seen).toEqual([{ line: 'eins', language: 'de' }]);
    const second = reviewSnapshot(tries.slice(1), [false], {}, 1, first);
    expect(second.seen?.map((s) => s.line)).toEqual(['eins', 'zwei']);
  });
});

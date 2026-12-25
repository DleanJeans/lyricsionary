import { readFileSync } from 'fs';
import { heldOptionWord } from '../src/utils/heldOption';

describe('holding a pick option to look it up (LYR-396)', () => {
  it('opens a word option itself, before and after answering', () => {
    expect(heldOptionWord('lyric', 'musst')).toBe('musst');
    expect(heldOptionWord('lyric', 'musst', 'have to')).toBe('musst');
  });

  it('opens the word shown under an answered meaning option, and nothing when none shows', () => {
    expect(heldOptionWord('meaning', 'still', 'ancora')).toBe('ancora');
    expect(heldOptionWord('meaning', 'still')).toBeUndefined();
  });

  const src = readFileSync('src/components/WordQuiz.tsx', 'utf8');

  it('keeps an answered option holdable, while a tap still does nothing', () => {
    expect(src).toMatch(/onLongPress=\{held \? \(\) => lookUpOption\(held, index\) : undefined\}/);
    expect(src).toMatch(/disabled=\{answered \? !held : tapped !== null\}/);
    const lookUp = src.slice(src.indexOf('const lookUpOption'), src.indexOf('const select ='));
    expect(lookUp).not.toMatch(/if \(answered\) return/);
    expect(src.slice(src.indexOf('const select ='))).toMatch(/^const select = \(index: number\) => \{\s*if \(answered/);
  });
});

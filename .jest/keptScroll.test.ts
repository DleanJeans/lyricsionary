import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { heightToKeep } from '../src/utils/keptScroll';

// LYR-658: the sidebar's scroll jumped after Next word, the card being empty for a moment and then shorter
const src = (path: string) => readFileSync(join(__dirname, '..', 'src', 'components', path), 'utf8');

describe('the sidebar scroll stays put as the Quick quiz moves on', () => {
  it('keeps just enough height for where it is scrolled to', () => {
    expect(heightToKeep(237, 728)).toBe(965);
    expect(heightToKeep(236.4, 728)).toBe(965);
    expect(heightToKeep(-900, 728)).toBe(0);
  });

  it('wraps the Today tab, where the quiz is', () => {
    const panel = src('ProgressPanel.tsx');
    const today = panel.slice(panel.indexOf("tab === 'today'"), panel.indexOf("tab === 'progress'"));
    expect(today).toMatch(/<KeptScrollView[\s\S]*<QuickQuiz[\s\S]*<\/KeptScrollView>/);
  });

  it('never empties the card on a tap: the next question goes up in the same draw, the scroll held', () => {
    const quiz = src('QuickQuiz.tsx');
    expect(quiz).not.toContain('setAsked(null)');
    expect(quiz).toMatch(/const moveOn = [^\n]*\{\n\s+holdScroll\(\);\n\s+ask\(list, silent\);/);
  });
});

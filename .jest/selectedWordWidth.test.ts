import { readFileSync } from 'node:fs';

// A bold word is wider, so bolding the tapped word re-wrapped justified paragraphs and made them jump
describe('the selected word in a lyric or book line', () => {
  it('keeps its width: no font weight changes with selection', () => {
    const source = readFileSync('src/components/LyricLineWords.tsx', 'utf8');
    expect(source).not.toMatch(/fontWeight/);
  });
});

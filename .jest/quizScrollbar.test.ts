import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

// The quiz's scrollbar ran over the cards: the scroll now reaches out through the card's padding
describe('review quiz scrollbar', () => {
  it('sits in the card padding, beside the content', () => {
    expect(source).toContain('quizScroll: { marginHorizontal: -CARD_PADDING }');
    expect(source).toContain('quizScrollBody: { paddingHorizontal: CARD_PADDING }');
    expect(source).toMatch(/\[styles\.quizScroll, inline && styles\.inlineBody\]/);
    expect(source).toMatch(/styles\.bodyAboveDock, styles\.quizScrollBody\]/);
    expect(source).toContain('paddingHorizontal: CARD_PADDING,');
  });
});

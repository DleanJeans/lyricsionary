import { readFileSync } from 'fs';
import { pickResultOptions, resolvePickResultView } from '../src/utils/pickResult';

const word = (w: string, definition: string, language = 'Italian') =>
  ({ id: w, word: w, language, contexts: [{ definition }], definitions: [] } as any);

describe('pick quiz result in Review (LYR-132)', () => {
  const words = [word('un', 'a, an'), word('una', 'a; an'), word('ancora', 'still')];

  it('starts compact on phones and with meanings on web, then keeps the chosen view', () => {
    expect(resolvePickResultView('auto', 'android')).toBe('compact');
    expect(resolvePickResultView('auto', 'web')).toBe('meanings');
    expect(resolvePickResultView('compact', 'web')).toBe('compact');
    expect(resolvePickResultView('meanings', 'android')).toBe('meanings');
  });

  it('keeps all options in order, marking the answer and a wrong pick, with word meanings', () => {
    const options = pickResultOptions(["un'", 'un', "l'", 'una'], 1, 3, 'lyric', { word: 'un', language: 'Italian' }, words);
    expect(options.map((o) => o.state)).toEqual(['other', 'right', 'other', 'wrong']);
    expect(options[3]).toEqual({ text: 'una', state: 'wrong', note: 'a' });
    expect(options[0].note).toBeUndefined();
  });

  it('notes the word each meaning option belongs to', () => {
    const options = pickResultOptions(['still', 'a, an'], 1, 0, 'meaning', { word: 'un', language: 'Italian' }, words);
    expect(options[0]).toEqual({ text: 'still', state: 'wrong', note: 'ancora' });
    expect(options[1].note).toBe('un');
  });

  it('Review draws the options from the verdict, not a struck-through pick', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(src).toMatch(/<PickOptionsGrid options=\{verdict\.options\}/);
    // Below the word card, not above it
    expect(src.indexOf('<PickOptionsGrid')).toBeGreaterThan(src.indexOf('<AnsweredWordCard entry={current}'));
    expect(src).toMatch(/<PickOptionChips options=\{chips\}/);
  });
});

describe('pick result switch', () => {
  it('shows the Meanings button as just its icon', () => {
    const src = readFileSync('src/components/PickResultOptions.tsx', 'utf8');
    expect(src).not.toMatch(/'Meanings'\}<\/Text>/);
    expect(src).toMatch(/toMeanings \? null : <Text/);
  });
});

import { lookupInPanel, refreshedOption } from '../src/utils/quizOptionRefresh';

const words = [
  { id: 'a', word: 'faire', language: 'fr' },
  { id: 'b', word: 'Muss', language: 'de' },
];

describe('quizOptionRefresh', () => {
  it('shows the edited saved word by id', () => {
    expect(refreshedOption('Faire', 'fr', words, 'a')).toBe('faire');
  });
  it('finds a word saved since, spelled like the option apart from case', () => {
    expect(refreshedOption('Faire', 'fr', words, null)).toBe('faire');
  });
  it('leaves an option with no saved word, or another language, as it was', () => {
    expect(refreshedOption('Aller', 'fr', words, null)).toBe('Aller');
    expect(refreshedOption('muss', 'fr', words, null)).toBe('muss');
  });
  it('keeps the option when the saved word is gone', () => {
    expect(refreshedOption('Faire', 'fr', words, 'zzz')).toBe('Faire');
  });
  it('opens in the panel only when Learn hosts one', () => {
    expect(lookupInPanel('Learn')).toBe(true);
    expect(lookupInPanel('Words')).toBe(false);
    expect(lookupInPanel(null)).toBe(false);
  });
});

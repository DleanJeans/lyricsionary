import { doneQuizLabel } from '../src/utils/reviewDone';

describe('Review done quiz names (LYR-15)', () => {
  it('names a line quiz, not its id', () => {
    expect(doneQuizLabel('line-translate')).toBe('Translate and type the line');
    expect(doneQuizLabel('line-listen')).toBe('Listen and type the line');
  });
});

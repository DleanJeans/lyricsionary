import { quizHeaderRowWidth } from '../src/utils/splitWidth';

describe('quizHeaderRowWidth', () => {
  it('ends the row at the left half minus the header padding', () => {
    expect(quizHeaderRowWidth(true, 800)).toBe(768);
  });
  it('spans the screen outside a wide quiz', () => {
    expect(quizHeaderRowWidth(false, 800)).toBeNull();
  });
  it('spans the screen until the left half is measured', () => {
    expect(quizHeaderRowWidth(true, 0)).toBeNull();
  });
});

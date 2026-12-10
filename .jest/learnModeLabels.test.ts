import { LEARN_MODE_LABELS } from '../src/utils/quizBadge';

describe('Learn mode switch labels', () => {
  it('calls the quiz tab Review', () => {
    expect(LEARN_MODE_LABELS).toEqual({ song: 'Song', quiz: 'Review', write: 'Write' });
  });
});

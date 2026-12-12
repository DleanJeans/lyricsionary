import { splitPhraseMeaning } from '../src/utils/meaningDisplay';

describe('splitPhraseMeaning', () => {
  it('gives each word of a two-word phrase one word of a two-word meaning', () => {
    expect(splitPhraseMeaning('feel like', 0, 2)).toBe('feel');
    expect(splitPhraseMeaning('feel like', 1, 2)).toBe('like');
  });
  it('puts any other meaning over the first word', () => {
    expect(splitPhraseMeaning('get to know', 0, 2)).toBe('get to know');
    expect(splitPhraseMeaning('get to know', 1, 2)).toBe('');
    expect(splitPhraseMeaning('stop', 0, 2)).toBe('stop');
    expect(splitPhraseMeaning('stop', 1, 2)).toBe('');
  });
  it('shows nothing for an empty meaning', () => {
    expect(splitPhraseMeaning('', 0, 2)).toBe('');
  });
});

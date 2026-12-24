import { clearLineAt } from '../src/utils/clearLine';

describe('clearLineAt', () => {
  it('empties the line and keeps the count', () => {
    expect(clearLineAt(['a', 'b', 'c'], 1)).toEqual(['a', '', 'c']);
  });
  it('ignores out-of-range', () => {
    const l = ['a'];
    expect(clearLineAt(l, 3)).toBe(l);
  });
});

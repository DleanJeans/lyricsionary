import { lineInputRows } from '../src/utils/lineInputRows';

describe('lineInputRows', () => {
  it('does not cap native inputs so wrapped lines show fully', () => {
    expect(lineInputRows('android')).toBeUndefined();
    expect(lineInputRows('ios')).toBeUndefined();
  });
  it('keeps one row on web where autoGrowWeb sizes it', () => {
    expect(lineInputRows('web')).toBe(1);
  });
});

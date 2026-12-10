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

import { showReferenceRow } from '../src/utils/lineInputRows';

describe('showReferenceRow', () => {
  it('hides the original row when the original line is empty', () => {
    expect(showReferenceRow('')).toBe(false);
    expect(showReferenceRow('   ')).toBe(false);
    expect(showReferenceRow(undefined)).toBe(false);
  });
  it('shows it when there is text', () => {
    expect(showReferenceRow('Hallo')).toBe(true);
  });
});

import { bookColumns } from '../src/utils/books/columns';

describe('bookColumns', () => {
  it('stays one column on phones', () => {
    expect(bookColumns(400, false)).toBe(1);
    expect(bookColumns(1600, false)).toBe(1);
  });
  it('uses 2 then 3 columns as width allows, never more', () => {
    expect(bookColumns(500, true)).toBe(1);
    expect(bookColumns(760, true)).toBe(2);
    expect(bookColumns(1150, true)).toBe(3);
    expect(bookColumns(3000, true)).toBe(3);
  });
  it('is one column before it is measured', () => {
    expect(bookColumns(0, true)).toBe(1);
  });
});

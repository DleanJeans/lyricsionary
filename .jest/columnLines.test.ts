import { columnRowCount, editCell, mergeCellUp } from '../src/utils/columnLines';

describe('columnRowCount', () => {
  it('is the longest column, never less than one', () => {
    expect(columnRowCount(['a\nb\nc', 'x', ''])).toBe(3);
    expect(columnRowCount([''])).toBe(1);
  });
});

describe('editCell', () => {
  it('sets one row', () => {
    expect(editCell('a\nb\nc', 1, 'B').lyrics).toBe('a\nB\nc');
  });
  it('pads a short column up to the row', () => {
    expect(editCell('a', 3, 'x').lyrics).toBe('a\n\n\nx');
  });
  it('splits on Enter and puts the caret at the start of the new row', () => {
    expect(editCell('hello world', 0, 'hello\n world')).toEqual({ lyrics: 'hello\n world', focusRow: 1, cursor: 0 });
  });
  it('ends the caret after a multi-line paste', () => {
    const r = editCell('a\nz', 0, 'p\nq\nr');
    expect(r.lyrics).toBe('p\nq\nr\nz');
    expect(r.focusRow).toBe(2);
    expect(r.cursor).toBe(1);
  });
});

describe('mergeCellUp', () => {
  it('joins the row onto the one above and puts the caret at the join', () => {
    expect(mergeCellUp('ab\ncd\nef', 1)).toEqual({ lyrics: 'abcd\nef', focusRow: 0, cursor: 2 });
  });
  it('does nothing on the first row or past the end', () => {
    expect(mergeCellUp('ab\ncd', 0)).toBeNull();
    expect(mergeCellUp('ab', 3)).toBeNull();
  });
});

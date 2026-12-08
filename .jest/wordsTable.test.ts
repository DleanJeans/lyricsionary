import { wordsTableColumns } from '../src/utils/wordsTable';

describe('Words table rows on wide web', () => {
  it('lets the lyric line take the free width, with fixed columns around it', () => {
    const cols = wordsTableColumns(true);
    expect(cols.line).toBe('flex');
    expect(typeof cols.meaning).toBe('number');
    expect(typeof cols.song).toBe('number');
  });

  it('gives the free width to the meaning when lyric lines are hidden', () => {
    const cols = wordsTableColumns(false);
    expect(cols.line).toBeNull();
    expect(cols.song).toBeNull();
    expect(cols.meaning).toBe('flex');
  });
});

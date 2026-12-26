import { readFileSync } from 'fs';
import { ROW_ACTIONS_SLOT_WIDTH, wordsTableColumns } from '../src/utils/wordsTable';

describe('Words table rows on wide web', () => {
  it('lets the lyric line take the free width, with fixed columns around it', () => {
    const cols = wordsTableColumns(true);
    expect(cols.line).toBe('flex');
    expect(typeof cols.meaning).toBe('number');
  });

  it('lets song and artist names share the free width and never cuts them off (LYR-436)', () => {
    expect(wordsTableColumns(true).song).toBe('flex');
    const card = readFileSync('src/components/WordCard.tsx', 'utf8');
    expect(card).not.toMatch(/styles\.wordsSong\}\s+numberOfLines/);
  });

  it('gives the free width to the meaning when lyric lines are hidden', () => {
    const cols = wordsTableColumns(false);
    expect(cols.line).toBeNull();
    expect(cols.song).toBeNull();
    expect(cols.meaning).toBe('flex');
  });
});

describe('Unsaved row action buttons (LYR-220)', () => {
  it('keeps a slot wide enough for Mark 100% and Ignore (two 30px buttons and a 2px gap)', () => {
    expect(ROW_ACTIONS_SLOT_WIDTH).toBeGreaterThanOrEqual(30 * 2 + 2);
  });
});

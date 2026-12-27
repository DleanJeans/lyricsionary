import { readFileSync } from 'fs';
import { ROW_ACTIONS_SLOT_WIDTH, SKILLS_WIDTH, tableSkillsFor, wordsTableColumns, wordsTableFits } from '../src/utils/wordsTable';
import { skillPercentTip } from '../src/utils/skillPercents';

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

describe('CEFR level column (LYR-532)', () => {
  it('has a thin column of its own, after the word and out of its cell', () => {
    for (const lines of [true, false]) expect(wordsTableColumns(lines).level).toBeLessThanOrEqual(40);
    const card = readFileSync('src/components/WordCard.tsx', 'utf8');
    expect(card).toMatch(/width\(cols\.level\)\]\}>\s+<WordLevelPill/);
    expect(card.slice(card.indexOf('function WordAndIpa'), card.indexOf('function FoldingRow'))).not.toContain('WordLevelPill');
    expect(readFileSync('src/components/WordsTableHead.tsx', 'utf8')).toContain('width(cols.level)]}>CEFR<');
  });
});

describe('Next quiz column (LYR-532)', () => {
  it('centres its times under its name', () => {
    expect(readFileSync('src/components/WordCard.tsx', 'utf8')).toMatch(/rowDue: \{\s*justifyContent: 'center'/);
    expect(readFileSync('src/components/WordsTableHead.tsx', 'utf8')).toContain("due: { textAlign: 'center' }");
  });
});

describe('Unsaved row action buttons (LYR-220)', () => {
  it('keeps a slot wide enough for Mark 100% and Ignore (two 30px buttons and a 2px gap)', () => {
    expect(ROW_ACTIONS_SLOT_WIDTH).toBeGreaterThanOrEqual(30 * 2 + 2);
  });
});

describe('Skill % in the rows (LYR-437)', () => {
  it('gives each skill a column when wide, folds to the block when narrower, and keeps cards below that', () => {
    expect(tableSkillsFor(1609, true)).toBe('columns');
    expect(tableSkillsFor(1168, true)).toBe('block');
    expect(tableSkillsFor(1168, false)).toBe('columns');
    expect(wordsTableFits(588, true, true)).toBe(false);
    expect(wordsTableFits(700, false, true)).toBe(false);
    expect(wordsTableFits(700, false)).toBe(true);
  });

  it('puts the song under its line beside the block, and leaves rows off the web as they were', () => {
    expect(wordsTableColumns(true, 'block').song).toBe('under');
    expect(wordsTableColumns(true, 'columns').song).toBe('flex');
    expect(wordsTableColumns(true).skills).toBeNull();
  });

  it('leaves the line and song room at the narrowest width of each layout', () => {
    for (const [width, skills] of [[1360, 'columns'], [960, 'block']] as const) {
      const c = wordsTableColumns(true, skills);
      const cells = skills === 'columns' ? 9 : 8;
      const fixed = c.word + c.level + c.score + SKILLS_WIDTH[skills] + (c.meaning as number) + c.due + (cells - 1) * 12 + 40 + 30;
      expect(width - fixed).toBeGreaterThanOrEqual(180);
    }
  });

  it('says on hover why a skill has no %', () => {
    const row = { skill: 'writing', points: 0, note: null, locked: false, unlockAt: null, active: false } as const;
    expect(skillPercentTip(row)).toBe('Writing: 0%');
    expect(skillPercentTip({ ...row, note: '50%', unlockAt: 50 })).toBe('Writing: unlocks at Meaning 50%');
    expect(skillPercentTip({ ...row, skill: 'listening', note: 'No audio' })).toBe('Listening: no recording');
  });
});

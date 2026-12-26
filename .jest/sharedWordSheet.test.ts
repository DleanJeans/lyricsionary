import { readFileSync } from 'fs';
import { join } from 'path';
import { SCREEN_PADDING, sheetInset } from '../src/utils/sheetInset';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('One word sheet for songs and books (LYR-224)', () => {
  it('the sheet sits in from the screen sides as far as the content, on top of what its parent already does', () => {
    // Learn's sheet sits in a full-width screen, the reader's in a padded one: both end up the same distance in
    expect(sheetInset(0)).toEqual({ left: SCREEN_PADDING, right: SCREEN_PADDING });
    expect(sheetInset(SCREEN_PADDING)).toEqual({ left: 0, right: 0 });
    expect(src('components/WordSheet.tsx')).toContain('sheetInset(parentInset)');
  });

  it('the reader tells its sheets that the screen already sits in', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read.match(/<WordSheet\s+parentInset=\{SCREEN_PADDING\}/g)?.length).toBe(4);
    // Learn's screen has no padding, so its sheet takes the inset itself
    expect(src('screens/LearnScreen.tsx')).not.toContain('parentInset=');
  });

  it('a word tapped in a book is saved like one tapped in a song, so both show the saved word card', () => {
    const read = src('screens/ReadScreen.tsx');
    const learn = src('screens/LearnScreen.tsx');
    expect(read).toContain('useTapAutoSave({');
    expect(learn).toContain('useTapAutoSave({');
    // The book's place goes on the saved context, the song's on Learn's
    expect(read).toContain('source: cardBook ?? null');
    expect(learn).toContain('songId: song.id, songName: song.songName');
    // The lookup-and-save lives only in the shared hook now
    expect(learn).not.toContain('addOrUpdateWord(savedWord');
    expect(src('hooks/useTapAutoSave.ts')).toContain("addOrUpdateWord(savedWord, wordLanguage, pronunciation?.ipa[0], [context], 'Seen'");
    // The card shows it loading and then Saved, as in Learn
    expect(read).toContain('loading={fetchingWord === selected.word}');
    expect(read).toContain('justSaved={!!selectedEntry && justSavedWord');
  });

  it('the saved context keeps where it was tapped', () => {
    const hook = src('hooks/useTapAutoSave.ts');
    expect(hook).toMatch(/context: selectedLine \?\? '',[\s\S]*\.\.\.source,/);
  });
});

describe('Word sheet skill list (LYR-224)', () => {
  it('the sheet leaves out the "Tap a skill to set it" hint but keeps the ring that sets all skills (LYR-315)', () => {
    const skills = src('components/WordSkills.tsx');
    expect(skills).toContain('{onSetAll ? (');
    expect(skills).not.toContain('!bare && (onSetAll');
    expect(skills).toContain('onSetSkill && !editing && !bare &&');
    expect(src('components/WordCard.tsx')).toContain('<WordSkillBars entry={item} bare={inSheet}');
    expect(skills).toContain('<WordSkillBars entry={entry} onSetSkill={onSetSkill} onSetAll={onSetAll} />');
  });
});

describe('Reader sheet clears the system navbar (LYR)', () => {
  it('the reader gives its sheets a bottom inset, at least 48 when the menus are hidden', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read.match(/bottomInset=\{sheetBottomInset\}/g)?.length).toBe(4);
    expect(read).toContain('Math.max(safeBottom, 48)');
    expect(read).toContain('setNavigationBarHidden(uiHidden)');
    expect(src('components/WordSheet.tsx')).toContain('8 + bottomInset');
  });
});

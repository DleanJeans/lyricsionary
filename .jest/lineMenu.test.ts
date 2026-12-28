import { readFileSync } from 'fs';
import { join } from 'path';
import { isBack, LINE_MENU_GAP, LINE_MENU_MIN, lineOverMenu } from '../src/utils/lineOverMenu';

const read = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('the held line shows over its menu (LYR-585)', () => {
  const phone = { screen: 780, menu: 370, top: 130, lineTop: 165, lineHeight: 180 };
  /** Where the line and the menu end up */
  const placed = (at: Parameters<typeof lineOverMenu>[0]) => {
    const { scrollTo, maxHeight } = lineOverMenu(at);
    const lineTop = at.lineTop - scrollTo;
    return { lineTop, lineBottom: lineTop + at.lineHeight, menuTop: at.screen - (maxHeight ?? at.menu) };
  };

  it('leaves the lyrics and the menu alone when both fit', () => {
    expect(lineOverMenu(phone)).toEqual({ scrollTo: 0 });
  });

  it('scrolls the lyrics just enough when the menu would cover the translation', () => {
    const at = { ...phone, lineTop: 200, lineHeight: 230 };
    const { lineTop, lineBottom, menuTop } = placed(at);
    expect(menuTop - lineBottom).toBe(LINE_MENU_GAP);
    expect(lineTop).toBeGreaterThanOrEqual(at.top);
  });

  it('makes the menu shorter for a line that needs more room, never under the header', () => {
    const at = { ...phone, screen: 600 };
    const { lineTop, lineBottom, menuTop } = placed(at);
    expect(lineOverMenu(at).maxHeight).toBe(600 - 130 - 180 - LINE_MENU_GAP);
    expect(lineTop).toBe(at.top);
    expect(menuTop - lineBottom).toBe(LINE_MENU_GAP);
  });

  it('keeps some of the menu under a very long line, whose translation still shows', () => {
    const at = { ...phone, lineHeight: 700 };
    const { lineBottom, menuTop } = placed(at);
    expect(lineOverMenu(at).maxHeight).toBe(LINE_MENU_MIN);
    expect(menuTop - lineBottom).toBe(LINE_MENU_GAP);
  });

  it('keeps scrolling back until the lyrics are where they were, as Android scrolls before the lines are laid out', () => {
    expect(isBack(480.4, 481)).toBe(true);
    expect(isBack(155, 481)).toBe(false);
    const hook = read('hooks/useLineOverMenu.ts');
    expect(hook).toMatch(/!isBack\(scrollY\.current, to\.y\)\) \{\s+returning\.current = setTimeout\(\(\) => goBack\(tries - 1\)/);
    // A finger on the lyrics ends it
    expect(read('components/LearnLyricsView.tsx')).toMatch(/onScrollBeginDrag=\{\(\) => \{\s+overMenu\.dragged\(\);/);
  });

  it('opens from a held translation as from the line, and shows only that line until it closes', () => {
    const view = read('components/LearnLyricsView.tsx');
    expect(view).toContain('onLongPress={onHold}');
    expect(view).toContain('onHold={hold}');
    const learn = read('screens/LearnScreen.tsx');
    expect(learn).toContain('onHoldLine={setHeldLine}');
    // Drawn from the held line, never by turning 1 by 1 itself on, so it's as it was once the menu closes
    expect(learn).toContain('const shownLine = heldLine ?? lineByLine;');
    expect(learn).toContain('onlyLines={shownLine !== null ? new Set([shownLine])');
  });

  it('has no copy of the line, no dimmed lyrics, and ends just over the system buttons', () => {
    const menu = read('components/LineActionSheet.tsx');
    expect(menu).toMatch(/<ActionSheet[^>]* clear /);
    expect(menu).not.toContain('head=');
    const sheet = read('components/ActionSheet.tsx');
    expect(sheet).toMatch(/<SafeAreaProvider>\s+<Sheet/);
    expect(sheet).toContain('useSafeAreaInsets().bottom + 12');
  });

  it('starts with the language, and keeps the two edit rows together (LYR-587)', () => {
    const menu = read('components/LineActionSheet.tsx');
    const at = ['label="Language"', 'label="Say this line"', 'label="Copy"', 'label="Edit line"', "'Edit translation'", "'Ignore line'"].map((row) => menu.indexOf(row));
    expect(at.every((i) => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

declare const __dirname: string;
export {};
declare const require: (path: string) => any;
const fs = require('fs');
const path = require('path');

describe('Learn line hover buttons (LYR-106)', () => {
  const read = (f: string): string => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  it('LearnScreen gives the view an edit button, and a play button only for synced lyrics', () => {
    const src = read('screens/LearnScreen.tsx');
    expect(src).toContain('onEditLine={');
    expect(src).toMatch(/onPlayLine=\{spotifyConnected && spotify\.timings === 'ready'/);
  });
  it('the line view wraps each original line in LineHoverActions, which only shows on web while hovered', () => {
    expect(read('components/LearnLyricsView.tsx')).toContain('<LineHoverActions');
    const hover = read('components/LineHoverActions.tsx');
    expect(hover).toContain("Platform.OS !== 'web'");
    expect(read('components/LearnLyricsView.tsx')).toContain('lineBlockHover(setHovered)');
    expect(read('components/LearnLyricsView.tsx')).toContain("alignItems: 'baseline'");
    expect(hover).toContain('bottom: 0');
    expect(hover).not.toContain('borderRadius: 14');
  });
});

describe('Learn line hover buttons for the long-press actions (LYR-106)', () => {
  const read = (f: string): string => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  it('offers copy, edit, ignore, language and translation buttons with tooltips', () => {
    const hover = read('components/LineHoverActions.tsx');
    for (const tip of [
      'Copy',
      'Edit line',
      'Unignore line',
      'Ignore line',
      'Change language',
      'Edit translation',
    ])
      expect(hover).toMatch(new RegExp(`["']${tip}["']`));
    expect(hover).toContain('gap: 0');
  });
  it('LearnScreen wires each one to the same actions as the long-press sheet', () => {
    const src = read('screens/LearnScreen.tsx');
    for (const prop of [
      'onCopyLine={copyLine}',
      'onToggleIgnoreLine=',
      'onChangeLineLanguage={setHeldLine}',
      'onEditLineTranslation=',
    ])
      expect(src).toContain(prop);
  });
});

describe('Learn line hover buttons stay while the mouse is on them', () => {
  const read = (f: string): string => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  it('the line block tracks the mouse with pointerenter/pointerleave, not a Pressable hover', () => {
    // react-native-web ends a Pressable's hover when the mouse is over a Pressable inside it (its hover
    // "contain" lock), so the block hid its buttons the moment the mouse reached one
    const view = read('components/LearnLyricsView.tsx');
    expect(view).toContain('lineBlockHover(setHovered)');
    expect(view).not.toMatch(/onHoverIn|onHoverOut|hoverable \? Pressable/);
  });
  it('lineBlockHover shows the buttons on mouse enter and hides them on leave', async () => {
    const { lineBlockHover } = await import('../src/utils/lineBlockHover');
    const calls: boolean[] = [];
    const hover = lineBlockHover((hovered) => calls.push(hovered));
    hover.onPointerEnter({
      nativeEvent: {
        pointerType: 'mouse',
      },
    });
    hover.onPointerLeave({
      nativeEvent: {
        pointerType: 'mouse',
      },
    });
    expect(calls).toEqual([
      true,
      false,
    ]);
  });
  it('lineBlockHover ignores touches, which are taps, not hovers', async () => {
    const { lineBlockHover } = await import('../src/utils/lineBlockHover');
    const calls: boolean[] = [];
    const hover = lineBlockHover((hovered) => calls.push(hovered));
    hover.onPointerEnter({
      nativeEvent: {
        pointerType: 'touch',
      },
    });
    hover.onPointerLeave({
      nativeEvent: {
        pointerType: 'touch',
      },
    });
    expect(calls).toEqual([]);
  });
});

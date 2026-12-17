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
    expect(read('components/LearnLyricsView.tsx')).toContain('onHoverIn');
    expect(read('components/LearnLyricsView.tsx')).toContain("alignItems: 'baseline'");
    expect(hover).toContain('bottom: 0');
    expect(hover).not.toContain('borderRadius: 14');
  });
});

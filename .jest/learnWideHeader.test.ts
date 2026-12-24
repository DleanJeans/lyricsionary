export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source: string = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

describe('Learn header on wide layouts', () => {
  it('sits in the left pane, so the split line runs up to the top of the screen', () => {
    const left = source.indexOf('learnSplitStyles.left : styles.narrowLeft');
    const inLeft = source.indexOf('{isWide && learnHeader}', left);
    const divider = source.indexOf('learnSplitStyles.handle', left);
    expect(inLeft).toBeGreaterThan(left);
    expect(inLeft).toBeLessThan(divider);
    expect(source).toContain('{!isWide && learnHeader}');
  });
  it('puts the buttons at the right end of the switch row', () => {
    const style = source.slice(source.indexOf('headerSwitchRow: {'));
    expect(style.slice(0, 200)).toContain("justifyContent: 'space-between'");
  });
});

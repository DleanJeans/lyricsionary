import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-326: Books' Learn > Review filled the whole width on web until a word was tapped
describe('wide Review with no song open', () => {
  const pane = read('src/components/HostedReviewPane.tsx');

  it('always shows the right panel on wide layouts, not only once a word is open', () => {
    expect(pane).toContain('lookupPanel ? null : <LearnWordPlaceholder />');
    expect(pane).not.toContain('isWide && lookupPanel &&');
  });

  it("splits like Learn's Song mode: same styles and dragged width", () => {
    for (const file of [pane, read('src/screens/LearnScreen.tsx')]) {
      expect(file).toContain('useLearnSplit()');
      expect(file).toContain('learnSplitStyles.left');
      expect(file).toContain('learnSplitStyles.right');
    }
  });
});

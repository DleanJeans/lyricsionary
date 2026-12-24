declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('Back to review strip on wide Words', () => {
  const words = read('src/screens/WordsScreen.tsx');
  it('sits in the top row to the right of the tabs on wide screens', () => {
    expect(words).toContain('{isWide && backToReviewShown && !showSearch && <BackToReviewStrip inline />}');
  });
  it('stays the floating bottom strip on phones', () => {
    expect(words).toContain('{!isWide && <BackToReviewStrip />}');
  });
});

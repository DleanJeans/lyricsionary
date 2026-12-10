export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('Words opens Word Details in a right panel on wide layouts', () => {
  it('hosts Look Up while wide and focused, and opens words through openLookup', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toMatch(/setHosted\(isWide && wordsFocused \? 'Words' : null\)/);
    expect(words).toContain('<WordLookupScreen embedded />');
    expect(words).not.toMatch(/navigation\.navigate\('WordLookup'/);
  });
  it('only opens the panel for the screen that hosts it', () => {
    const embedded = read('src/navigation/embeddedLookup.ts');
    expect(embedded).toMatch(/hosted === params\.source/);
  });
});

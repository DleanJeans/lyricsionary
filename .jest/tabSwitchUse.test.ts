declare const require: (m: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

// Every tab row (Learn modes, Words views, Look Up sources) shares one TabSwitch so they look the same
describe('tab buttons share TabSwitch', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  it.each(['src/components/LearnActionBar.tsx', 'src/screens/WordsScreen.tsx', 'src/screens/WordLookupScreen.tsx'])('%s uses it', (f) => {
    expect(read(f)).toContain('<TabSwitch');
  });
});

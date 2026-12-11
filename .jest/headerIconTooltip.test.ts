declare const __dirname: string;
export {};
declare const require: (path: string) => any;
const fs = require('fs');
const path = require('path');

describe('Word Details header icons', () => {
  it('show their name as a hover tooltip through withTooltip (a title prop on the touchable is dropped on web)', () => {
    const source: string = fs.readFileSync(path.join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    const icon = source.slice(source.indexOf('function HeaderIcon'), source.indexOf('export default function WordLookupScreen'));
    expect(icon).toContain('withTooltip(');
    expect(icon).not.toContain('title:');
  });
});

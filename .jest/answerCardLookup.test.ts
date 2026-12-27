export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');

describe('answered word card look up', () => {
  it('opens Look Up when the word is tapped', () => {
    expect(source).toMatch(/<AnsweredWordCard [^>]*onLookUp=\{\(\) => guardPeek\(\(\) => onLookUp\(entry, line, songId, songName\)\)\}/);
    expect(source).toMatch(/<Text style=\{styles\.cardWord\} onPress=\{onLookUp\}/);
  });
});

export {};
declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');

const source: string = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

describe('Learn screen hooks', () => {
  it('calls no hook after the early return for "no song", so opening a song keeps the hook count (React #310)', () => {
    const start = source.indexOf('export default function LearnScreen');
    const early = source.indexOf('\n  if (!song) {', start);
    const end = source.indexOf('\n}\n', early);
    expect(early).toBeGreaterThan(start);
    const afterReturn = source.slice(early, end);
    // Hooks at the component's top level sit two spaces in
    const hooks = afterReturn.split('\n').filter((line) => /^  (const .*= )?use[A-Z]\w*\(/.test(line));
    expect(hooks).toEqual([]);
  });
});

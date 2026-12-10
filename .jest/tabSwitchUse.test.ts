const fs: any = jest.requireActual('fs');
const root: string = (globalThis as any).process.cwd();

// Every tab row (Learn modes, Words views, Look Up sources) shares one TabSwitch so they look the same
describe('tab buttons share TabSwitch', () => {
  const read = (f: string) => fs.readFileSync(`${root}/${f}`, 'utf8');
  it.each(['src/components/LearnActionBar.tsx', 'src/screens/WordsScreen.tsx', 'src/screens/WordLookupScreen.tsx'])('%s uses it', (f) => {
    expect(read(f)).toContain('<TabSwitch');
  });
});

// LYR-19: the Learn mode switch only shrinks to icons on narrow screens; wide layouts keep the labels
describe('Learn mode switch stays expanded on wide layouts', () => {
  it('only passes short when not wide', () => {
    const src = fs.readFileSync(`${root}/src/screens/LearnScreen.tsx`, 'utf8');
    expect(src).toContain('short={!inQuiz && !isWide}');
  });
});

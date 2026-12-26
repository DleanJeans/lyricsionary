import fs from 'fs';
import path from 'path';

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe('native animation driver', () => {
  it('is never asked for on the web, which has none and warns', () => {
    const offenders = files(path.join(__dirname, '../src')).filter((file) =>
      /useNativeDriver:\s*true/.test(fs.readFileSync(file, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});

// Libraries that ask for it unless told otherwise (LYR-454)
describe('native animation driver in libraries', () => {
  const src = path.join(__dirname, '../src');

  it('is turned off on the web for every Swipeable', () => {
    const offenders = files(src).filter((file) => {
      const code = fs.readFileSync(file, 'utf8');
      const rows = code.match(/<Swipeable\s/g)?.length ?? 0;
      return rows !== (code.match(/useNativeAnimations=\{USE_NATIVE_DRIVER\}/g)?.length ?? 0);
    });
    expect(offenders).toEqual([]);
  });

  it('is patched out of the emoji picker, which asks for it even while closed', () => {
    // The app build reads src/, the web build lib/module/
    const picker = path.join(__dirname, '../node_modules/rn-emoji-keyboard');
    const offenders = ['src/components', 'lib/module/components']
      .flatMap((dir) => fs.readdirSync(path.join(picker, dir), { recursive: true, encoding: 'utf8' }).map((name) => path.join(picker, dir, name)))
      .filter((file) => /\.(tsx?|js)$/.test(file) && /useNativeDriver:\s*true/.test(fs.readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

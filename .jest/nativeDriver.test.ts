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

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

describe('expo-notifications on web', () => {
  it('is never loaded: every file that imports it has a .web version that does not', () => {
    const imports = (path: string) => /from 'expo-notifications'/.test(readFileSync(path, 'utf8'));
    const leaks = [...files('src'), 'App.tsx', 'index.ts']
      .filter((path) => existsSync(path) && /\.tsx?$/.test(path) && imports(path))
      .filter((path) => {
        const web = path.replace(/(\.web)?(\.tsx?)$/, '.web$2');
        return !existsSync(web) || imports(web);
      });
    expect(leaks).toEqual([]);
  });
});

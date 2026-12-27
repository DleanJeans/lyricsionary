import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

describe('buttons that open a word say "Look up" (LYR-512)', () => {
  it('has no button labelled "Open (in) Word Editor"', () => {
    const labelled = sources(join(__dirname, '../src')).filter((file) =>
      /(>|label=\{?["'`]|Label=\{?["'`])\s*Open (in )?(the )?Word Editor/i.test(readFileSync(file, 'utf8')),
    );
    expect(labelled).toEqual([]);
  });
});

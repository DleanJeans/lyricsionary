import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { expect, test } from 'vitest';

const root = join(__dirname, '..');
const doc = readFileSync(join(root, 'docs/ui-patterns.md'), 'utf8');

// LYR-554: docs/ui-patterns.md points at the component for each pattern
test('every file it names exists', () => {
  const named = [...doc.matchAll(/`([\w/]+\.tsx?)`/g)].map((m) => m[1]);
  expect(named.length).toBeGreaterThan(30);
  // A bare name is a component listed after one with its folder
  const missing = named.filter((f) => !existsSync(join(root, 'src', f.includes('/') ? f : `components/${f}`)));
  expect(missing).toEqual([]);
});

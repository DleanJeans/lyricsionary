import { readFileSync } from 'fs';
import { join } from 'path';
import { expect, test } from 'vitest';

const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');

// LYR-543: the search bar and the listening bar slide in and out instead of popping
test("Learn's search bar opens and shuts its space smoothly", () => {
  const learn = read('screens/LearnScreen.tsx');
  expect(learn).toContain('<Collapse open={searchOpen && !besideSwitch}>');
  expect(learn).toContain('<Collapse open={buttonsCollapsed && searchOpen}');
  expect(learn).toContain('exiting={FadeOutRight');
  expect(learn).not.toMatch(/searchOpen && !besideSwitch && searchBar/);
});

test("a book's search bars and listening bar do too", () => {
  const reader = read('screens/ReadScreen.tsx');
  expect(reader).toContain('<Collapse open={searchOpen}>');
  expect(reader).toContain('<Collapse open={barParts.search}>');
  expect(reader).toContain('<Collapse open={listening.on && !uiHidden}>');
});

test('a shutting bar keeps what it showed and leaves once shut', () => {
  const collapse = read('components/Collapse.tsx');
  expect(collapse).toContain('if (open) kept.current = children;');
  expect(collapse).toContain('closing={!open}');
  expect(collapse).toContain('setMounted(false)');
});

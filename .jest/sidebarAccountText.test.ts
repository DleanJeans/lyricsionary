import { readFileSync } from 'fs';
import { join } from 'path';
import { textGoesUnder } from '../src/utils/accountStatus';

// LYR-421: "Not signed in" and the sync status were cut off in the web sidebar
const source = readFileSync(join(__dirname, '../src/components/SidebarAccountRow.tsx'), 'utf8');

describe('sidebar account row', () => {
  it('wraps its text instead of cutting it', () => expect(source).not.toContain('numberOfLines'));
});

// LYR-510: the gray text is one line
describe('sidebar account row on one line', () => {
  it('drops the text under the avatar only when it does not fit beside it', () => {
    expect(textGoesUnder(98, 88, 34, 7)).toBe(true);
    expect(textGoesUnder(149, 88, 34, 7)).toBe(false);
    // Not measured yet
    expect(textGoesUnder(0, 0, 34, 7)).toBe(false);
  });

  it('shows no "Not signed in" title, only the gray text', () => {
    expect(source).not.toMatch(/>\s*Not signed in|: 'Not signed in' :/);
  });
});

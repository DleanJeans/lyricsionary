import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-421: "Not signed in" and the sync status were cut off in the web sidebar
const source = readFileSync(join(__dirname, '../src/components/SidebarAccountRow.tsx'), 'utf8');

describe('sidebar account row', () => {
  it('wraps its text instead of cutting it', () => expect(source).not.toContain('numberOfLines'));
});

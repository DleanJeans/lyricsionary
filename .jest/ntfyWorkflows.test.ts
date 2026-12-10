// @ts-nocheck
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', '.github', 'workflows', f), 'utf8');

describe('ntfy success alerts carry the commit message', () => {
  it('web deployed', () => {
    const line = read('web.yml').split('\n').find((l) => l.includes('Web deploy done'))!;
    expect(line).toContain('$COMMIT_MSG');
  });
  it('preview build ready', () => {
    const line = read('eas.yml').split('\n').find((l) => l.includes('outputs.zip-filename }}" "https://ntfy.sh'))!;
    expect(line).toContain('$commit');
  });
});

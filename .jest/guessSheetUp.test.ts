import { readFileSync } from 'fs';
import { join } from 'path';

const src = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8');

describe('the word card while it asks to guess a meaning (LYR-537)', () => {
  it('is pulled all the way up in songs and books', () => {
    expect(src('screens/LearnScreen.tsx')).toContain('pulledUp={guess.pending && !dictationPanel && !sayLinePanel && !gapPanel}');
    expect(src('screens/ReadScreen.tsx')).toContain('pulledUp={guess.pending}');
  });

  it('goes to its biggest when the guess starts, also on the first and the next word', () => {
    const sheet = src('components/WordSheet.tsx');
    expect(sheet).toContain('const opensAt = pulledUp ? biggest : restingHeight;');
    expect(sheet).toContain('if (pulledUp) settleTo(biggest);');
    expect(sheet.match(/settleTo\(opensAt\)/g)).toHaveLength(2);
  });
});

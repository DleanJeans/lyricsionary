import fs from 'fs';
import path from 'path';

describe('vocabulary test word boxes (LYR-141)', () => {
  it('do not hold pressIn back, so a very short click counts', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/components/VocabTest.tsx'), 'utf8');
    expect(source).toContain('delayPressIn: 0');
  });
});

import fs from 'fs';
import path from 'path';

describe('back to review strip (LYR-193)', () => {
  it('never cuts its text short', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/components/BackToReviewStrip.tsx'), 'utf8');
    expect(source).not.toContain('numberOfLines');
  });
});

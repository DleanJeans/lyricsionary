import { readFileSync } from 'fs';

describe('pick quiz result', () => {
  const src = readFileSync('src/components/WordQuiz.tsx', 'utf8');
  it('keeps all options after answering, dimming the unpicked ones', () => {
    expect(src).not.toMatch(/state === 'other'\) return null/);
    expect(src).toMatch(/state === 'other'\) && styles\.optionDimmed/);
  });
});

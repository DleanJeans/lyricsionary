import { readFileSync } from 'fs';

it('centers the translation hint in speak quizzes like the line', () => {
  const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  expect(src).toContain('style={[styles.hint, speak && styles.lineCentered]}');
});

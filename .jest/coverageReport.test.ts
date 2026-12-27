import { readFileSync } from 'node:fs';

describe('coverage report', () => {
  it('counts every source file, also the ones no test runs', () => {
    const config = readFileSync('vitest.config.ts', 'utf8');
    expect(config).toContain("include: ['src/**/*.{ts,tsx}']");
    expect(readFileSync('package.json', 'utf8')).toContain('"test:coverage": "vitest run --coverage"');
  });
});

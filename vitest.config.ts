import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Files that mock modules or change globals get a fresh module graph each (isolate);
// the rest share workers, which saves a few seconds of startup per file.
const STATEFUL = /\bvi\.(mock|resetModules|useFakeTimers|spyOn|stubGlobal)\b|\bglobalThis\b|\bglobal\.|\bfetch\s*=/;
const files = readdirSync('.jest').filter((f) => f.endsWith('.test.ts')).map((f) => `.jest/${f}`);
const stateful = files.filter((f) => STATEFUL.test(readFileSync(f, 'utf8')));

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['.jest/setup.ts'],
    coverage: {
      // Every source file, so one no test ever runs shows as 0% instead of being left out
      include: ['src/**/*.{ts,tsx}'],
      reporter: ['text-summary', 'html'],
      reportOnFailure: true,
    },
    projects: [
      { extends: true, test: { name: 'isolated', include: stateful } },
      { extends: true, test: { name: 'shared', include: ['.jest/**/*.test.ts'], exclude: stateful, isolate: false } },
    ],
  },
});

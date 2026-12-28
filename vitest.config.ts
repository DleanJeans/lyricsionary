import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Files in .jest/profiles run with two storages, as Metro bundles the phone app (metro.config.js, LYR-602): the files in
// src/services/profiles get the phone's own, kept in memory, and the rest of the app the one of the open profile
const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const phoneStorage = {
  name: 'phone-storage',
  enforce: 'pre' as const,
  resolveId(source: string, importer?: string) {
    if (source !== '@react-native-async-storage/async-storage') return undefined;
    return importer?.includes('/src/services/profiles/') ? path('.jest/profiles/phoneStorage.ts') : path('src/services/profiles/scopedAsyncStorage.ts');
  },
};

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
      { extends: true, test: { name: 'shared', include: ['.jest/**/*.test.ts'], exclude: [...stateful, '.jest/profiles/**'], isolate: false } },
      { extends: true, plugins: [phoneStorage], test: { name: 'profiles', include: ['.jest/profiles/*.test.ts'] } },
    ],
  },
});

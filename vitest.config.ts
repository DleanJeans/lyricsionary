import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['.jest/**/*.test.ts'],
    environment: 'node',
    globals: true,
    setupFiles: ['.jest/setup.ts'],
  },
});

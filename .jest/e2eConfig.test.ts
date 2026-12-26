import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const load = () => {
  delete require.cache[require.resolve('../app.config.js')];
  return require('../app.config.js');
};

describe('the emulator test build (LYR-483)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('takes no updates, so it runs the commit it was built from', () => {
    vi.stubEnv('E2E', '1');
    expect(load().updates.enabled).toBe(false);
  });

  it('leaves updates on in every other build', () => {
    vi.stubEnv('E2E', '');
    expect(load().updates.enabled).not.toBe(false);
  });
});

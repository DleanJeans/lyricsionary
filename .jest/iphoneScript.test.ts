import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('pnpm iphone', () => {
  it('rebuilds ios/ only when native inputs change or --clean is passed', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'iphone-'));
    for (const sub of ['scripts', 'bin', 'plugins']) mkdirSync(path.join(dir, sub));
    copyFileSync(path.join(__dirname, '../scripts/iphone.sh'), path.join(dir, 'scripts/iphone.sh'));
    writeFileSync(path.join(dir, 'package.json'), '{}');
    // Stand-ins for the Mac and pnpm: log each call, and make ios/ on prebuild
    const stubs = {
      uname: 'echo Darwin',
      node: 'echo "node $*" >> calls',
      pnpm: 'echo "$*" >> calls\ncase "$*" in *prebuild*) rm -rf ios; mkdir ios;; esac',
    };
    for (const [name, body] of Object.entries(stubs)) {
      writeFileSync(path.join(dir, 'bin', name), `#!/bin/sh\n${body}\n`);
      chmodSync(path.join(dir, 'bin', name), 0o755);
    }
    const prebuilds = (...args: string[]) => {
      writeFileSync(path.join(dir, 'calls'), '');
      execFileSync('bash', [path.join(dir, 'scripts/iphone.sh'), ...args], {
        env: { ...process.env, PATH: `${path.join(dir, 'bin')}:${process.env.PATH}` },
      });
      const calls = readFileSync(path.join(dir, 'calls'), 'utf8');
      expect(calls).toContain('node scripts/installIphone.js');
      return calls.includes('expo prebuild');
    };

    expect(prebuilds()).toBe(true);
    expect(prebuilds()).toBe(false);
    writeFileSync(path.join(dir, 'plugins/new.js'), 'module.exports = 1;');
    expect(prebuilds()).toBe(true);
    expect(prebuilds()).toBe(false);
    // The app's own native code (LYR-628)
    mkdirSync(path.join(dir, 'modules'));
    writeFileSync(path.join(dir, 'modules/New.swift'), 'import UIKit');
    expect(prebuilds()).toBe(true);
    expect(prebuilds()).toBe(false);
    expect(prebuilds('--clean')).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });
});

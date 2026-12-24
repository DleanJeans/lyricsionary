import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';

const root = join(__dirname, '..');
const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
const dirs: string[] = [];

/** app.config.js as EAS reads it, from a folder with or without the iPhone's Google file */
function configWith({ plist, env = {} }: { plist?: string; env?: Record<string, string> } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lyr-config-'));
  dirs.push(dir);
  for (const file of ['app.config.js', 'app.json']) copyFileSync(join(root, file), join(dir, file));
  if (plist) writeFileSync(join(dir, 'GoogleService-Info.plist'), plist);
  for (const [key, value] of Object.entries({ APP_VARIANT: 'preview', EAS_BUILD_PROFILE: '', ...env })) vi.stubEnv(key, value);
  return createRequire(join(dir, 'app.config.js'))('./app.config.js');
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const PLIST = '<plist><dict><key>REVERSED_CLIENT_ID</key><string>com.googleusercontent.apps.1-a</string></dict></plist>';

describe('iPhone build config', () => {
  it('builds without Google sign-in until its file has an iOS client', () => {
    for (const plist of [undefined, '<plist><dict/></plist>']) {
      const config = configWith({ plist });
      expect(config.ios.googleServicesFile).toBeUndefined();
      expect(config.extra.iosGoogleSignIn).toBeUndefined();
    }
  });

  it('uses the Google file once it is there, and keeps the EAS project', () => {
    const config = configWith({ plist: PLIST });
    expect(config.ios.googleServicesFile).toBe('./GoogleService-Info.plist');
    expect(config.extra.iosGoogleSignIn).toBe(true);
    expect(config.extra.eas.projectId).toBeTruthy();
  });

  it("leaves the file out of the dev build, whose bundle ID it isn't for", () => {
    expect(configWith({ plist: PLIST, env: { APP_VARIANT: 'development' } }).ios.googleServicesFile).toBeUndefined();
  });

  it('numbers only TestFlight builds, by time', () => {
    expect(configWith().ios.buildNumber).toBeUndefined();
    expect(configWith({ env: { EAS_BUILD_PROFILE: 'testflight' } }).ios.buildNumber).toMatch(/^\d{8}\.\d{1,4}$/);
  });

  it('keeps Android and the runtime version the same with or without the file', () => {
    const { android, runtimeVersion, plugins } = configWith();
    const withFile = configWith({ plist: PLIST, env: { EAS_BUILD_PROFILE: 'testflight' } });
    expect(withFile.android).toEqual(android);
    expect(withFile.runtimeVersion).toEqual(runtimeVersion);
    expect(withFile.plugins).toEqual(plugins);
  });

  it('has a profile for registered iPhones and one for TestFlight, both on the preview channel', () => {
    expect(eas.build.preview.ios.distribution).toBe('internal');
    expect(eas.build.preview.channel).toBe('preview');
    expect(eas.build.testflight).toEqual({ extends: 'preview', ios: { distribution: 'store' } });
    // Not set for both platforms: the preview APK keeps its own
    expect(eas.build.preview.distribution).toBeUndefined();
  });
});

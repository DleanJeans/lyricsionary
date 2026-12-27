import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const { buildHint, iphonesFrom, iphonesFromTrace, reachable, teamsFrom, teamsFromXcode } = require('../scripts/installIphone.js');
const fixture = (name: string) => path.join(__dirname, 'fixtures/iphone', name);

// The shape `xcrun devicectl list devices --json-output` writes; Xcode 27 also lists simulators there
const device = (udid: string, over: { link?: object; device?: object; hardware?: object } = {}) => ({
  connectionProperties: { pairingState: 'paired', transportType: 'wired', tunnelState: 'disconnected', ...over.link },
  deviceProperties: { name: `Phone ${udid}`, osVersionNumber: '27.3.1', developerModeStatus: 'enabled', ...over.device },
  hardwareProperties: { platform: 'iOS', reality: 'physical', udid, ...over.hardware },
});
const devices = (...list: object[]) => ({ info: { jsonVersion: 5 }, result: { devices: list } });

describe('finding the iPhone', () => {
  it('leaves out simulators, watches and iPhones out of reach', () => {
    const phones = iphonesFrom(
      devices(
        device('SIM', { hardware: { reality: 'simulated' } }),
        device('WATCH', { hardware: { platform: 'watchOS' } }),
        device('AWAY', { link: { tunnelState: 'unavailable' } }),
        device('HERE'),
      ),
    );
    expect(reachable(phones).map((phone: { udid: string }) => phone.udid)).toEqual(['HERE']);
  });

  it('reads the other list Xcode has, without the Mac, offline iPhones and simulators', () => {
    const list = [
      '== Devices ==',
      'My MacBook (5B0D2C1E-1111-2222-3333-444455556666)',
      "Test iPhone (27.3.1) (00008130-001A2B3C4D5E6F70)",
      '',
      '== Devices Offline ==',
      'Old iPhone (26.1) (00008101-000A2B3C4D5E6F70)',
      '',
      '== Simulators ==',
      'iPhone 18 Pro Simulator (27.1) (F852F897-E237-4900-A00E-504F5C61EED1)',
    ].join('\n');
    expect(iphonesFromTrace(list)).toEqual([{ udid: '00008130-001A2B3C4D5E6F70', name: "Test iPhone", paired: true, reachable: true }]);
    expect(iphonesFromTrace('')).toEqual([]);
  });

  it('says what to do when there is none, or it does not trust the Mac', () => {
    expect(() => reachable(iphonesFrom(devices()))).toThrow(/Plug it in/);
    expect(() => reachable(iphonesFrom({}))).toThrow(/Plug it in/);
    expect(() => reachable(iphonesFrom(devices(device('NEW', { link: { pairingState: 'unpaired' } }))))).toThrow(/Phone NEW doesn't trust/);
  });
});

it('takes the team from usable development certificates only, by their OU', () => {
  const read = (name: string) => readFileSync(fixture(name), 'utf8');
  expect(teamsFrom(read('identities.txt'), read('certificates.txt'))).toEqual(['TEAM123456']);
  expect(teamsFrom('     0 valid identities found\n', read('certificates.txt'))).toEqual([]);
});

it("reads the team from Xcode's own account, paid or free", () => {
  const settings = `{
    "someone@example.com" =     (
                {
            isFreeProvisioningTeam = 1;
            teamID = PERSONAL12;
            teamName = "Someone (Personal Team)";
            teamType = "Personal Team";
        },
                {
            isFreeProvisioningTeam = 0;
            teamID = "12COMPANY3";
        }
    );
}`;
  expect(teamsFromXcode(settings)).toEqual(['PERSONAL12', '12COMPANY3']);
  expect(teamsFromXcode('')).toEqual([]);
});

it('names the step to take for the failures a free account meets', () => {
  expect(buildHint('error: iOS 27.2 is not installed. Please download it')).toMatch(/-downloadPlatform iOS/);
  expect(buildHint("error: No Account for Team \"TEAM123456\". Add a new account")).toMatch(/Settings > Accounts/);
  expect(buildHint('error: Signing for "Lyricsionary" requires a development team.')).toMatch(/Signing & Capabilities/);
  expect(buildHint('error: No signing certificate "iOS Development" found')).toMatch(/Worldwide Developer Relations - G3/);
  expect(buildHint("error: cannot find 'x' in scope")).toBeNull();
});

describe('the whole run, with stand-ins for Apple\'s tools', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'install-iphone-'));
    mkdirSync(path.join(dir, 'bin'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  // No certificate that macOS calls valid, though it's there; or none at all
  let keychain: 'valid' | 'untrusted' | 'empty' = 'valid';
  let xcodeSettings = '';
  beforeEach(() => {
    keychain = 'valid';
    xcodeSettings = '';
  });

  const run = (list: object, xcodebuild = 'mkdir -p "$HOME/Library/Developer/Xcode/DerivedData/Lyricsionary-free/Build/Products/Release-iphoneos/Lyricsionary.app"') => {
    writeFileSync(path.join(dir, 'devices.json'), JSON.stringify(list));
    const stubs = {
      security:
        keychain === 'empty'
          ? 'echo "     0 valid identities found"'
          : `case "$*" in ${keychain === 'untrusted' ? '"find-identity -v"*) echo "     0 valid identities found";; ' : ''}find-identity*) cat "${fixture('identities.txt')}";; *) cat "${fixture('certificates.txt')}";; esac`,
      defaults: `printf '%s' '${xcodeSettings}'`,
      xcrun: 'echo "xcrun $*" >> "$CALLS/calls"\ncase "$*" in *"devicectl list devices"*) for last; do :; done; cp "$CALLS/devices.json" "$last";; esac',
      xcodebuild: `echo "xcodebuild $*" >> "$CALLS/calls"\n${xcodebuild}`,
      plutil: 'echo com.dleanjeans.lyricsionary.free',
    };
    for (const [name, body] of Object.entries(stubs)) {
      writeFileSync(path.join(dir, 'bin', name), `#!/bin/sh\n${body}\n`);
      chmodSync(path.join(dir, 'bin', name), 0o755);
    }
    const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts/installIphone.js')], {
      encoding: 'utf8',
      env: { ...process.env, HOME: dir, CALLS: dir, PATH: `${path.join(dir, 'bin')}:${process.env.PATH}` },
    });
    const calls = existsSync(path.join(dir, 'calls')) ? readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n') : [];
    return { ...result, calls };
  };

  it('signs with the team, builds for that iPhone, installs and opens the app', () => {
    const { status, stdout, calls } = run(devices(device('UDID1')));
    expect(status).toBe(0);
    expect(calls[1]).toContain('-destination id=UDID1');
    expect(calls[1]).toContain('DEVELOPMENT_TEAM=TEAM123456');
    expect(calls[1]).toContain('-configuration Release');
    expect(calls[1]).toContain('-allowProvisioningUpdates -allowProvisioningDeviceRegistration');
    expect(calls[2]).toMatch(/device install app --device UDID1 .*Release-iphoneos\/Lyricsionary\.app$/);
    expect(calls[3]).toBe('xcrun devicectl device process launch --terminate-existing --device UDID1 com.dleanjeans.lyricsionary.free');
    expect(stdout).toContain('installed and open');
  });

  it("still finds the team when macOS doesn't call the certificate valid, or there is only Xcode's account", () => {
    keychain = 'untrusted';
    expect(run(devices(device('UDID1'))).calls[1]).toContain('DEVELOPMENT_TEAM=TEAM123456');
    keychain = 'empty';
    xcodeSettings = '{ teamID = PERSONAL12; }';
    expect(run(devices(device('UDID1'))).calls.at(-3)).toContain('DEVELOPMENT_TEAM=PERSONAL12');
    xcodeSettings = '';
    expect(run(devices(device('UDID1'))).stderr).toMatch(/No Apple Account found/);
  });

  it('stops before the long build when the iPhone is missing or has Developer Mode off', () => {
    expect(run(devices()).stderr).toMatch(/Plug it in/);
    const off = run(devices(device('UDID1', { device: { developerModeStatus: 'disabled' } })));
    expect(off.stderr).toMatch(/Developer Mode is off/);
    expect(off.calls.join()).not.toContain('xcodebuild');
  });

  it('shows the error and the next step when the build fails, and installs nothing', () => {
    const { status, stderr, calls } = run(devices(device('UDID1')), 'echo "error: No Account for Team TEAM123456."; exit 65');
    expect(status).toBe(1);
    expect(stderr).toContain('error: No Account for Team TEAM123456.');
    expect(stderr).toMatch(/sign in again in Xcode/);
    expect(calls.join()).not.toContain('install app');
  });
});

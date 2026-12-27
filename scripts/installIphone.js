// Builds ios/ for the plugged-in iPhone, signs it with this Mac's Apple Development certificate, installs and opens it.
// Run by scripts/iphone.sh. Uses Apple's tools directly: `expo run:ios` on SDK 55 stops with Xcode 27, even for a real
// iPhone, because it first looks for the Simulator app, which Xcode 27 no longer has. From SDK 56 it doesn't.
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { X509Certificate } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline/promises');

const NAME = 'Lyricsionary';
const root = path.join(__dirname, '..');
// Xcode's own cache folder, so a rebuild of ios/ doesn't lose what's already compiled
const derivedData = path.join(os.homedir(), 'Library/Developer/Xcode/DerivedData', `${NAME}-free`);
const app = path.join(derivedData, 'Build/Products/Release-iphoneos', `${NAME}.app`);
const log = path.join(root, '.expo/xcodebuild.log');

class Stop extends Error {}

/** The iPhones this Mac knows, from `devicectl list devices`: paired ones it can reach now first. */
function iphonesFrom(json) {
  return (json?.result?.devices ?? [])
    .filter(({ hardwareProperties: hardware }) => hardware?.platform === 'iOS' && hardware.udid && hardware.reality !== 'simulated')
    .map(({ connectionProperties: link, deviceProperties: device, hardwareProperties: hardware }) => ({
      udid: hardware.udid,
      name: device?.name ?? hardware.marketingName ?? 'iPhone',
      paired: link?.pairingState === 'paired',
      reachable: link?.pairingState === 'paired' && link?.tunnelState !== 'unavailable',
      developerModeOff: device?.developerModeStatus === 'disabled',
    }));
}

/** The same from `xctrace list devices`, in case a newer Xcode writes the list above another way. */
function iphonesFromTrace(text) {
  const [, plugged = ''] = text.split(/^== Devices ==$/m);
  return [...plugged.split(/^== /m)[0].matchAll(/^(.+) \([\d.]+\) \(([0-9A-Fa-f-]{20,})\)$/gm)].map(([, name, udid]) => ({ udid, name, paired: true, reachable: true }));
}

/** The one to install on, or why there isn't one. */
function reachable(phones) {
  const ready = phones.filter((phone) => phone.reachable);
  if (ready.length) return ready;
  const [known] = phones;
  if (known && !known.paired) throw new Stop(`${known.name} doesn't trust this Mac yet. Unlock it, tap Trust, then run this again.`);
  throw new Stop('No iPhone found. Plug it in, unlock it and tap Trust if it asks, then run this again.');
}

/** Teams with an Apple Development certificate. The team ID is the certificate's OU, not the code in its name. */
function teamsFrom(identities, pems) {
  const usable = new Set([...identities.matchAll(/^\s*\d+\) ([0-9A-F]{40}) "/gm)].map((match) => match[1]));
  const teams = new Set();
  for (const pem of pems.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? []) {
    const { fingerprint, subject } = new X509Certificate(pem);
    const field = (key) => subject.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1];
    if (usable.has(fingerprint.replaceAll(':', '')) && /Develop(ment|er)/.test(field('CN') ?? '') && field('OU')) teams.add(field('OU'));
  }
  return [...teams];
}

/** Teams of the accounts signed in to Xcode, from its settings. The free one is "Personal Team". */
function teamsFromXcode(settings) {
  return [...new Set([...settings.matchAll(/\bteamID = "?([A-Z0-9]{10})"?;/g)].map((match) => match[1]))];
}

function buildArgs(udid, team) {
  return [
    '-workspace', `ios/${NAME}.xcworkspace`, '-scheme', NAME, '-configuration', 'Release',
    '-destination', `id=${udid}`, '-destination-timeout', '60', '-derivedDataPath', derivedData,
    // Makes the free profile and adds this iPhone to it
    '-allowProvisioningUpdates', '-allowProvisioningDeviceRegistration',
    `DEVELOPMENT_TEAM=${team}`, 'CODE_SIGN_STYLE=Automatic', 'build',
  ];
}

/** What to do about a failed build, for the causes a free account runs into. */
function buildHint(output) {
  if (/iOS [\d.]+ is not installed/.test(output)) return 'Xcode is missing its iOS part. Run: xcodebuild -downloadPlatform iOS';
  if (/Developer Mode/i.test(output)) return DEVELOPER_MODE;
  if (/No Accounts?\b|No account for team|Unable to log in|session has expired/i.test(output))
    return 'Xcode needs your Apple Account: sign in again in Xcode > Settings > Accounts, then run this again.';
  if (/maximum (App ID|number of apps)/i.test(output)) return 'Your free Apple account is at its limit of apps. Remove another one you installed this way, or wait 7 days.';
  if (/device is locked|unlock/i.test(output)) return 'Unlock the iPhone and keep it unlocked, then run this again.';
  if (/errSecInternalComponent/.test(output)) return "macOS didn't let the signing certificate be used. Run this again and choose Always Allow when it asks for your Mac password.";
  if (/No signing certificate|not trusted|unable to build chain|doesn't include signing certificate/i.test(output))
    return 'macOS doesn\'t trust the signing certificate yet. Download "Worldwide Developer Relations - G3" from https://www.apple.com/certificateauthority/, double-click it to add it to Keychain Access, then run this again.';
  if (/Signing|provisioning profile/i.test(output))
    return `Signing failed. Open ios/${NAME}.xcworkspace, pick your Personal Team under Signing & Capabilities, then run this again.`;
  return null;
}

const DEVELOPER_MODE = 'Developer Mode is off. On the iPhone, turn on Settings > Privacy & Security > Developer Mode. It restarts, then run this again.';

async function choose(question, options, label) {
  if (options.length === 1 || !process.stdin.isTTY) return options[0];
  options.forEach((option, i) => console.log(`  ${i + 1}. ${label(option)}`));
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (;;) {
      const picked = options[Number(await prompt.question(`${question} (1-${options.length}) `)) - 1];
      if (picked) return picked;
    }
  } finally {
    prompt.close();
  }
}

function listIphones() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iphone-'));
  const file = path.join(dir, 'devices.json');
  try {
    const run = spawnSync('xcrun', ['devicectl', 'list', 'devices', '--timeout', '10', '--json-output', file], { encoding: 'utf8' });
    if (!fs.existsSync(file)) throw new Stop(`Xcode couldn't list iPhones. If it's in Applications, run: sudo xcode-select -s /Applications/Xcode.app\n${run.stderr ?? ''}`);
    const phones = iphonesFrom(JSON.parse(fs.readFileSync(file, 'utf8')));
    return phones.length ? phones : iphonesFromTrace(spawnSync('xcrun', ['xctrace', 'list', 'devices'], { encoding: 'utf8' }).stdout ?? '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Who signs. A certificate macOS doesn't call valid still names its team, and with none, Xcode's own account does:
 * xcodebuild then makes or repairs what's missing, or says what's wrong.
 */
function listTeams() {
  const read = (command, ...args) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 2 ** 26 }).stdout ?? '';
  const pems = read('security', 'find-certificate', '-a', '-p');
  const found = [
    () => teamsFrom(read('security', 'find-identity', '-v', '-p', 'codesigning'), pems),
    () => teamsFrom(read('security', 'find-identity', '-p', 'codesigning'), pems),
    () => teamsFromXcode(read('defaults', 'read', 'com.apple.dt.Xcode', 'IDEProvisioningTeamByIdentifier')),
    () => teamsFromXcode(read('defaults', 'read', 'com.apple.dt.Xcode', 'IDEProvisioningTeams')),
  ];
  for (const look of found) {
    const teams = look();
    if (teams.length) return teams;
  }
  throw new Stop('No Apple Account found to sign with. In Xcode > Settings > Accounts, add yours, then run this again. If it is there already, open ios/Lyricsionary.xcworkspace and pick your Personal Team under Signing & Capabilities first.');
}

/** Expo's own short build log, or null to print Xcode's lines as they are. */
function shortLog() {
  try {
    const cli = require.resolve('@expo/cli/package.json', { paths: [fs.realpathSync(path.dirname(require.resolve('expo/package.json')))] });
    const { ExpoRunFormatter } = require(require.resolve('@expo/xcpretty', { paths: [path.dirname(cli)] }));
    return ExpoRunFormatter.create(root, { xcodeProject: { name: `ios/${NAME}.xcworkspace`, isWorkspace: true }, isDebug: false });
  } catch {
    return null;
  }
}

function build(args) {
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const file = fs.openSync(log, 'w');
  const format = shortLog();
  return new Promise((resolve, reject) => {
    const xcodebuild = spawn('xcodebuild', args, { cwd: root, env: { ...process.env, RCT_NO_LAUNCH_PACKAGER: 'true' } });
    let output = '';
    let pending = '';
    const print = (text) => {
      if (!format) return process.stdout.write(text);
      for (const line of format.pipe(text)) console.log(line);
    };
    const read = (chunk) => {
      fs.writeSync(file, chunk);
      output += chunk;
    };
    xcodebuild.stdout.setEncoding('utf8').on('data', (chunk) => {
      read(chunk);
      pending += chunk;
      const end = pending.lastIndexOf('\n') + 1;
      if (end) print(pending.slice(0, end));
      pending = pending.slice(end);
    });
    xcodebuild.stderr.setEncoding('utf8').on('data', read);
    xcodebuild.on('error', reject);
    xcodebuild.on('close', (code) => {
      if (pending) print(pending);
      fs.closeSync(file);
      if (code === 0) return resolve();
      const errors = [...new Set(output.split('\n').filter((line) => /\berror:/.test(line)))].slice(-10);
      reject(new Stop([`The build failed. The whole log is in ${path.relative(root, log)}.`, ...errors, buildHint(errors.join('\n') || output.slice(-4000))].filter(Boolean).join('\n')));
    });
  });
}

function install(udid) {
  const args = ['devicectl', 'device', 'install', 'app', '--device', udid, app];
  for (let attempt = 1; ; attempt++) {
    const run = spawnSync('xcrun', args, { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
    if (run.status === 0) return;
    // The link to the iPhone can drop for a moment
    if (attempt === 3) throw new Stop(`The app is built, but it didn't install. Unlock the iPhone, then run this again.\n${run.stderr}`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 1000);
  }
}

function open(udid) {
  const bundleId = execFileSync('plutil', ['-extract', 'CFBundleIdentifier', 'raw', path.join(app, 'Info.plist')], { encoding: 'utf8' }).trim();
  const run = spawnSync('xcrun', ['devicectl', 'device', 'process', 'launch', '--terminate-existing', '--device', udid, bundleId], { encoding: 'utf8' });
  console.log(
    run.status === 0
      ? `\n${NAME} is installed and open on your iPhone. It works for 7 days, then run pnpm iphone again.`
      : `\n${NAME} is installed. If it won't open, trust your Apple Account on the iPhone in Settings > General > VPN & Device Management. It works for 7 days, then run pnpm iphone again.`,
  );
}

async function main() {
  // Both checked before the long build, so a missing step shows at once
  const team = await choose('Sign with which team?', listTeams(), (id) => id);
  const phone = await choose('Install on which iPhone?', reachable(listIphones()), ({ name }) => name);
  if (phone.developerModeOff) throw new Stop(DEVELOPER_MODE);
  console.log(`Building for ${phone.name}, signed by team ${team}. The first time takes a while.`);
  await build(buildArgs(phone.udid, team));
  install(phone.udid);
  open(phone.udid);
}

module.exports = { iphonesFrom, iphonesFromTrace, reachable, teamsFrom, teamsFromXcode, buildArgs, buildHint };

if (require.main === module) {
  main().catch((error) => {
    console.error(`\n${error instanceof Stop ? error.message : error.stack}`);
    process.exit(1);
  });
}

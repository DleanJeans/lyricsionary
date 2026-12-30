// Writes src/data/changelog.generated.json, the Changelog screen's list (LYR-644), from the commit messages
// "LYR-n: [screen or UI element] — [description]". metro.config.js runs it, so every build and update carries the
// list up to its own commit
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'src/data/changelog.generated.json');

const KEYS = /^LYR-\d+(?:[ ,•&]+(?:LYR-)?\d+)*:\s*/;
const TRAILING_KEY = /\s*\((LYR-\d+)\)\s*$/;
/** Changes only to the tests, which the app's users never see */
const TEST_ONLY = /emulator test/i;

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** One commit subject as its ticket codes, screen and description; null when it names no ticket */
function parseSubject(subject) {
  let text = subject.replace(/\s*Co-Authored-By:.*$/i, '').replace(/\s*[([]?\b(build-apk|skip ci)\b[)\]]?/gi, '').trim();
  const lead = text.match(KEYS);
  const trail = lead ? null : text.match(TRAILING_KEY);
  if (!lead && !trail) return null;
  const codes = (lead ?? trail)[0].match(/\d+/g).map((n) => `LYR-${n}`);
  text = lead ? text.slice(lead[0].length) : text.replace(TRAILING_KEY, '');
  if (!text || TEST_ONLY.test(text)) return null;
  const parts = text.match(/^(\[[^\]]+\]|[^—]{1,60}?)\s+—\s+(.+)$/);
  const area = parts ? parts[1].replace(/^\[|\]$/g, '') : '';
  return { codes, area, text: capital(parts ? parts[2] : text) };
}

/** Each ticket once, at its latest change, newest first. `log` is "<seconds>\t<subject>" lines, newest first */
function changelogFromLog(log) {
  const tickets = new Map();
  for (const line of log.split('\n')) {
    const tab = line.indexOf('\t');
    const change = tab > 0 && parseSubject(line.slice(tab + 1));
    if (!change) continue;
    const at = Number(line.slice(0, tab)) * 1000;
    for (const code of change.codes) {
      const ticket = tickets.get(code) ?? { code, at, changes: [] };
      ticket.changes.push({ area: change.area, text: change.text });
      tickets.set(code, ticket);
    }
  }
  return [...tickets.values()].sort((a, b) => b.at - a.at);
}

function writeChangelog() {
  // CHANGELOG_REPO: an APK is built in a copy of the repository without its history
  const repo = process.env.CHANGELOG_REPO || ROOT;
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  let entries = [];
  try {
    // GitHub's checkout takes only the last commit, also in the shared Android update job
    if (process.env.CI && git('rev-parse', '--is-shallow-repository').trim() === 'true') {
      try {
        git('fetch', '--unshallow', '--filter=tree:0', '--quiet', 'origin');
      } catch (error) {
        console.warn('Changelog: could not fetch the history', error.message);
      }
    }
    entries = changelogFromLog(git('log', '--format=%ct%x09%s'));
  } catch (error) {
    // No git here: keep the list already written
    if (fs.existsSync(OUT)) return;
  }
  const json = JSON.stringify(entries);
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== json) fs.writeFileSync(OUT, json);
}

module.exports = { parseSubject, changelogFromLog, writeChangelog };

if (require.main === module) writeChangelog();

#!/usr/bin/env node
// Presses every button of the web build and reports the ones that crash the app (LYR-578):
//   pnpm expo export --platform web && pnpm press            -> everything
//   pnpm press --since <commit>                             -> only screens the changes since then can touch
//   pnpm press --only sidebar,words --max-minutes 10
// Each press starts from a fresh page with made-up data (scripts/press/seed.js) and replays the presses that led
// to the button. Outside requests are blocked. Exit code 1 when a press crashed the app or threw an uncaught error.
// Needs Playwright (require('playwright')). It sees the web app only: not Android-only code, and no long presses.
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { ENTRIES, affectedEntries } = require('./press/affected');
const { seed } = require('./press/seed');

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const MAX_MS = Number(option('--max-minutes') || 45) * 60e3;
const MAX_DEPTH = Number(option('--depth') || 4);
const WORKERS = Number(option('--workers') || Math.min(4, os.cpus().length));
// Where the sidebar ends in the wide window
const SIDEBAR_WIDTH = 220;
const SIDEBAR_ONLY = ['sidebar', 'settings'];
const DIST = path.resolve(__dirname, '..', 'dist');

const ROUTES = {
  sidebar: '/songs',
  library: '/library',
  songs: '/songs',
  books: '/books',
  snippets: '/snippets',
  learn: '/learn/song-french',
  read: '/read/book-test',
  editor: '/editor/song-french',
  words: '/words',
  word: '/word/soleil?lang=French',
  history: '/reviews',
  changelog: '/changelog',
  // No address of its own: the sidebar's cog opens it
  settings: '/songs',
  // Drawn in the app's place while the profile is empty: started without the test data
  setup: '/library',
};
const SCREENS = Object.values(ROUTES).map((route) => route.split(/[/?]/)[1]);
// A phone, where the sidebar is a drawer, and a computer window, where it is beside the screen
const SIZES = { phone: { width: 412, height: 915 }, wide: { width: 1360, height: 860 } };

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
  const server = http.createServer((req, res) => {
    let file = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

// Runs in the page: numbers every button that can be pressed now and says what it is
function collect() {
  const selector = '[tabindex="0"],[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=link],[role=menuitem],button,a[href],input[type=checkbox]';
  document.querySelectorAll('[data-press]').forEach((el) => el.removeAttribute('data-press'));
  const siblings = new Map();
  const found = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.matches('input:not([type=checkbox]),textarea') || el.closest('[aria-disabled="true"],[disabled],[aria-hidden="true"]')) continue;
    let box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // Scroll the lists it is in to bring it on screen. Not scrollIntoView, which also drags a closed drawer in
    if (box.bottom > innerHeight || box.top < 0 || box.right > innerWidth || box.left < 0) {
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const at = el.getBoundingClientRect();
        const around = parent.getBoundingClientRect();
        if (/auto|scroll/.test(style.overflowY)) parent.scrollTop += at.top - around.top - (around.height - at.height) / 2;
        if (/auto|scroll/.test(style.overflowX)) parent.scrollLeft += at.left - around.left - (around.width - at.width) / 2;
      }
      box = el.getBoundingClientRect();
    }
    // Only what is on top: not a screen behind, and not what a dialog covers
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top || !(el.contains(top) || top.contains(el))) continue;
    const role = el.getAttribute('role') || el.tagName.toLowerCase();
    const name = (el.getAttribute('aria-label') || el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    // A list's rows look alike: the first few of each kind stand for the rest
    const kind = `${role}|${el.className}`;
    const parent = el.parentElement;
    const counts = siblings.get(parent) || new Map();
    siblings.set(parent, counts);
    const nth = counts.get(kind) || 0;
    counts.set(kind, nth + 1);
    if (nth >= 4) continue;
    const icon = /[\uE000-\uF8FF]|[\u{F0000}-\u{10FFFF}]/u.exec(el.textContent || '');
    const label = name.replace(/[\uE000-\uF8FF]|[\u{F0000}-\u{10FFFF}]/gu, '').trim() || (icon ? `icon ${icon[0].codePointAt(0).toString(16)}` : 'unlabelled');
    el.setAttribute('data-press', String(found.length));
    found.push({ key: `${role} ${label.replace(/\d+/g, '#')}`, label, x: box.x });
  }
  return found;
}

const NOISE = /Failed to fetch|NetworkError|Load failed|net::|ERR_|fetch failed|AbortError|The play\(\) request|NotAllowedError/i;

async function settle(page) {
  await page.waitForTimeout(250);
  let last = -1;
  for (let i = 0; i < 20; i++) {
    const size = await page.evaluate(() => document.body.innerHTML.length).catch(() => -1);
    if (size === last) return;
    last = size;
    await page.waitForTimeout(150);
  }
}

async function crashText(page) {
  return page.evaluate(() => {
    const text = document.body.innerText;
    return /Something went wrong|The app crashed last time/.test(text) && /Try again|Continue/.test(text) ? text.slice(0, 400) : null;
  }).catch(() => null);
}

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('No dist/: run `pnpm expo export --platform web` first');
  let entries = Object.keys(ENTRIES);
  const since = option('--since');
  if (since) {
    const changed = execFileSync('git', ['diff', '--name-only', since, 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    entries = affectedEntries(changed);
    console.log(`${changed.length} changed files touch: ${entries.join(', ') || 'no screen'}`);
  }
  if (option('--only')) entries = option('--only').split(',');
  if (!entries.length) return report({ pressed: 0, crashes: [], left: 0, entries });

  const { chromium } = require('playwright');
  const server = await serve();
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const newContext = async (options) => {
    const context = await browser.newContext(options);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    await context.route((url) => !url.href.startsWith(base) && !url.protocol.startsWith('data') && !url.protocol.startsWith('blob'), (route) => route.abort());
    return context;
  };

  // Seeded once, then every press starts from a copy of that storage
  const data = seed();
  const setup = await newContext();
  const first = await setup.newPage();
  await first.addInitScript((storage) => {
    if (!sessionStorage.getItem('seeded')) for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    sessionStorage.setItem('seeded', '1');
  }, data.storage);
  await first.goto(`${base}/songs`);
  await settle(first);
  await first.evaluate(async (text) => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('lyricsionary-books', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('texts');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    await new Promise((resolve) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').put(JSON.stringify(text), text.bookId);
      tx.oncomplete = resolve;
    });
  }, data.bookText);
  await first.waitForTimeout(1500);
  const storageState = await setup.storageState({ indexedDB: true });
  await setup.close();

  const queue = [];
  const seen = new Set();
  const crashes = [];
  const unreached = [];
  let pressed = 0;
  // Each entry's page as it opens is the first job; its buttons join the queue
  // The phone's sidebar opens with You in the bar under the other screens (LYR-609), so it needs no entry of its own
  for (const entry of entries) {
    for (const size of Object.keys(SIZES)) if (size === 'wide' || !SIDEBAR_ONLY.includes(entry)) queue.push({ entry, size, path: [] });
  }

  const push = (job, buttons) => {
    if (job.path.length >= MAX_DEPTH) return;
    for (const button of buttons) {
      if (seen.has(button.key)) continue;
      seen.add(button.key);
      queue.push({ entry: job.entry, size: job.size, path: [...job.path, button] });
    }
  };

  const press = async (page, key) => {
    const index = (await page.evaluate(collect)).findIndex((b) => b.key === key);
    if (index < 0) return false;
    const target = page.locator(`[data-press="${index}"]`);
    await target.click({ timeout: 3000 });
    await settle(page);
    return true;
  };

  async function run(job) {
    const context = await newContext({ viewport: SIZES[job.size], ...(job.entry === 'setup' ? {} : { storageState }) });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => !NOISE.test(e.message) && errors.push(e.message));
      page.on('dialog', (d) => d.accept().catch(() => {}));
      page.on('popup', (p) => p.close().catch(() => {}));
      page.on('filechooser', () => {});
      await page.goto(base + ROUTES[job.entry]);
      // Parts of a screen draw after it first looks still (the streaks, the Quick quiz)
      await page.waitForTimeout(600);
      await settle(page);
      // The settings have no address: in through the sidebar
      if (job.entry === 'settings') {
        const cog = (await page.evaluate(collect)).find((b) => b.key === 'button Settings');
        if (cog) await press(page, cog.key);
      }
      for (const step of job.path.slice(0, -1)) {
        if (!(await press(page, step.key))) return unreached.push(job);
      }
      const trail = job.path.map((b) => b.label);
      const last = job.path[job.path.length - 1];
      errors.length = 0;
      const screenOf = () => new URL(page.url()).pathname.split('/')[1];
      const before = screenOf();
      if (last && !(await press(page, last.key))) return unreached.push(job);
      if (last) {
        pressed++;
        if (args.includes('--verbose')) console.log(`[${job.entry}, ${job.size}] ${trail.join(' > ')}`);
      }
      const crash = await crashText(page);
      if (crash || errors.length) {
        crashes.push({ entry: job.entry, size: job.size, trail, screen: !!crash, error: errors[0] || crash });
        console.log(`${crash ? 'CRASH' : 'ERROR'} [${job.entry}, ${job.size}] ${trail.join(' > ') || '(on open)'}: ${(errors[0] || crash).split('\n')[0]}`);
        if (crash) return;
      }
      // A press that leaves for another screen ends here: that screen's buttons are pressed from its own start
      if (screenOf() !== before && SCREENS.includes(screenOf())) return;
      let buttons = await page.evaluate(collect);
      // The sidebar entry is about the sidebar: the screen's own buttons belong to that screen
      if (job.entry === 'sidebar' && job.size === 'wide' && !job.path.length) buttons = buttons.filter((b) => b.x < SIDEBAR_WIDTH);
      push(job, buttons);
    } catch (e) {
      unreached.push({ ...job, why: e.message.split('\n')[0] });
    } finally {
      await context.close();
    }
  }

  const started = Date.now();
  let running = 0;
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      while (Date.now() - started < MAX_MS) {
        // Shortest paths first, so a time limit leaves the deepest buttons
        const job = queue.shift();
        if (!job) {
          if (!running) break;
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
        }
        running++;
        await run(job);
        running--;
        if (pressed && pressed % 100 === 0) console.log(`${pressed} pressed, ${queue.length} waiting`);
      }
    }),
  );
  await browser.close();
  server.close();
  report({ pressed, crashes, left: queue.length, unreached, entries, minutes: (Date.now() - started) / 60e3 });
}

function report({ pressed, crashes, left, unreached = [], entries, minutes = 0 }) {
  const lines = [
    `## ${pressed} buttons pressed, ${crashes.filter((c) => c.screen).length} crashed the app, ${crashes.filter((c) => !c.screen).length} threw an error`,
    `Screens: ${entries.join(', ') || 'none touched'}. Took ${minutes.toFixed(1)} minutes.`,
    ...(left ? [`Time ran out with ${left} buttons not yet pressed.`] : []),
    ...crashes.map((c) => `- ${c.screen ? 'Crash' : 'Error'} in **${c.entry}** (${c.size}): ${c.trail.join(' > ') || '(on open)'}<br>${c.error.split('\n')[0]}`),
    ...(unreached.length ? [`<details><summary>${unreached.length} could not be pressed again</summary>`, '', ...unreached.map((u) => `- ${u.entry}: ${u.path.map((b) => b.label).join(' > ')}`), '</details>'] : []),
  ];
  console.log(`\n${lines.join('\n')}`);
  // Shown on the run's page, and readable through GitHub's API, which the job log isn't everywhere
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::notice::${pressed} buttons pressed, ${crashes.length} failed, ${left} not reached`);
    for (const c of crashes) console.log(`::error::${c.entry} (${c.size}): ${c.trail.join(' > ')}: ${c.error.split('\n')[0]}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  process.exitCode = crashes.length ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

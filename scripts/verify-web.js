#!/usr/bin/env node
// Smoke test of the deployed web build, to run after `pnpm ota`:
//   pnpm verify:web                 -> https://lyricsionary.expo.app
//   pnpm verify:web <url>           -> another deployment
//   pnpm verify:web --dist          -> the local dist/ folder (after expo export), served on localhost
//   pnpm verify:web --seed backup.json -> first load the data of a Settings > Export file into the page
//     (written to localStorage before the app starts; the web storage moves it into IndexedDB on first load)
// Checks: page loads and renders the app, no uncaught page errors or console errors, and the extension
// zips are real zips (not the HTML fallback). Exit code 1 on any failure.
// Needs Playwright (require('playwright')) and network access to the host being tested.
const fs = require('fs');
const http = require('http');
const path = require('path');

const args = process.argv.slice(2);
const seedIdx = args.indexOf('--seed');
const seedFile = seedIdx >= 0 ? args[seedIdx + 1] : null;
const useDist = args.includes('--dist');
let base = args.find((a, i) => !a.startsWith('--') && i !== seedIdx + 1) || process.env.WEB_URL || 'https://lyricsionary.expo.app';
const failures = [];
const fail = (msg) => { failures.push(msg); console.error('FAIL:', msg); };
const pass = (msg) => console.log('ok:', msg);

function serveDist() {
  const dist = path.resolve(__dirname, '..', 'dist');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.zip': 'application/zip', '.png': 'image/png', '.ico': 'image/x-icon' };
  const server = http.createServer((req, res) => {
    let file = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

(async () => {
  let server;
  if (useDist) {
    server = await serveDist();
    base = `http://localhost:${server.address().port}`;
  }
  base = base.replace(/\/$/, '');
  console.log('Verifying', base);

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  if (seedFile) {
    const backup = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
    if (backup.format !== 'lyricsionary-backup' || !backup.data) throw new Error(`${seedFile} is not a Lyricsionary export`);
    await page.addInitScript((data) => {
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    }, backup.data);
    console.log(`Seeded ${Object.keys(backup.data).length} keys from ${seedFile}`);
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

  try {
    const res = await page.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
    if (!res || !res.ok()) fail(`page returned ${res ? res.status() : 'no response'}`);
    else pass(`page loaded (${res.status()})`);
    await page.waitForTimeout(2000);
    const text = (await page.innerText('body')).trim();
    if (text.length < 10) fail('app rendered no text (blank page?)');
    else pass(`app rendered (${text.length} chars)`);
    await page.screenshot({ path: path.join(require('os').tmpdir(), 'verify-web.png') });
    console.log('screenshot: ' + path.join(require('os').tmpdir(), 'verify-web.png'));
  } catch (e) {
    fail(`could not load ${base}: ${e.message.split('\n')[0]}`);
  }

  // Expo's static server falls back to index.html for unknown paths, so check the zip magic bytes
  const { version } = require('../extension/version.json');
  for (const name of ['chrome', 'firefox']) {
    const url = `${base}/extension/lyricsionary-${name}-${version}.zip`;
    try {
      const r = await page.request.get(url);
      const body = await r.body();
      if (!r.ok()) fail(`${url} returned ${r.status()}`);
      else if (body.length < 4 || body[0] !== 0x50 || body[1] !== 0x4b) fail(`${url} is not a zip (got ${r.headers()['content-type']})`);
      else pass(`${name} extension zip (${body.length} bytes)`);
    } catch (e) {
      fail(`${url}: ${e.message.split('\n')[0]}`);
    }
  }

  errors.forEach((e) => fail(e));
  await browser.close();
  if (server) server.close();
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log('\nAll checks passed');
})();

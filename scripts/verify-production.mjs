/**
 * Verifies the built production bundle in a real browser, independently of the Vite dev server.
 *
 * 1. Runs `vite preview` against the existing `dist/` output (run `npm run build` first).
 * 2. Asserts the diagnostic bridge is NOT exposed on `window` in production.
 * 3. Plays through title -> campaign -> live board using only real UI clicks.
 * 4. Fails on any page error, console error, failed request or missing canvas.
 *
 * Cross-platform: uses Node's fetch, a free local port and Playwright-detected Chromium.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html is missing — run `npm run build` first.');
  process.exit(1);
}

const candidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = candidates.find((candidate) => existsSync(candidate));

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}

async function waitForUrl(url, child, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`vite preview exited early with code ${child.exitCode}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const outArg = process.argv.find((value) => value.startsWith('--out='));
const outFile = outArg ? outArg.slice('--out='.length) : '';
const port = await freePort();
const url = `http://127.0.0.1:${port}/`;
const viteBin = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
const preview = spawn(process.execPath, [viteBin, 'preview', '--port', String(port), '--strictPort'], {
  cwd: root,
  stdio: 'ignore',
  env: { ...process.env, FORCE_COLOR: '0' },
});

const result = { url, debugBridgeExposed: null, title: '', gameStarted: false, canvas: null, errors: [], failedRequests: [], missingDebugSymbolsInBundle: null };
let browser;
try {
  await waitForUrl(url, preview);
  browser = await chromium.launch({ executablePath, headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => result.errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') result.errors.push(`console: ${message.text()}`);
  });
  page.on('requestfailed', (request) => result.failedRequests.push(`${request.method()} ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) result.failedRequests.push(`${response.status()} ${response.url()}`);
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1 }).waitFor();
  result.title = (await page.locator('h1').innerText()).replace(/\s+/g, ' ').trim();

  // Diagnostic bridge must be absent, including all state-changing commands.
  const bridge = await page.evaluate(() => ({
    ownProperty: Object.prototype.hasOwnProperty.call(window, '__FROSTFALL__'),
    type: typeof window.__FROSTFALL__,
    keys: typeof window.__FROSTFALL__ === 'object' && window.__FROSTFALL__ ? Object.keys(window.__FROSTFALL__) : [],
    frostfallGlobals: Object.keys(window).filter((key) => /frostfall/i.test(key)),
  }));
  result.debugBridgeExposed = bridge.ownProperty || bridge.type !== 'undefined';
  if (result.debugBridgeExposed || bridge.keys.length > 0 || bridge.frostfallGlobals.length > 0) {
    throw new Error(`Debug bridge exposed in production build: ${JSON.stringify(bridge)}`);
  }

  // Real UI path only — no diagnostic helpers.
  await page.getByRole('button', { name: /New Vigil/i }).first().click();
  await page.getByRole('heading', { name: /Choose Your Vigil/i }).waitFor();
  await page.getByRole('button', { name: /Begin Vigil/i }).click();
  const canvas = page.locator('.ff-game__board canvas');
  await canvas.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  result.canvas = await canvas.evaluate((element) => ({
    width: element.width,
    height: element.height,
    clientWidth: element.clientWidth,
    clientHeight: element.clientHeight,
  }));
  result.gameStarted = result.canvas.width > 0 && result.canvas.clientWidth > 0;
  if (!result.gameStarted) throw new Error('Game canvas did not initialise in production');
  if (result.errors.length || result.failedRequests.length) {
    throw new Error(`Production page reported errors: ${JSON.stringify({ errors: result.errors, failed: result.failedRequests })}`);
  }

  // Scan built JS for diagnostic symbols as an additional guard (name should be tree-shaken).
  const assetsDir = join(dist, 'assets');
  const jsFiles = readdirSync(assetsDir).filter((file) => file.endsWith('.js'));
  const hits = jsFiles.filter((file) => readFileSync(join(assetsDir, file), 'utf8').includes('__FROSTFALL__'));
  result.missingDebugSymbolsInBundle = hits.length === 0;
  if (hits.length > 0) {
    // The runtime check above is authoritative; keep a warning-level note in the evidence.
    console.warn(`Note: __FROSTFALL__ string still present in built chunk(s): ${hits.join(', ')} (bridge is not exposed)`);
  }

  console.log(JSON.stringify(result, null, 2));
  if (outFile) {
    writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n');
    console.log(`Saved ${outFile}`);
  }
} catch (error) {
  console.error('Production verification FAILED:', error.message);
  result.errors.push(error.message);
  if (outFile) writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n');
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  preview.kill();
}

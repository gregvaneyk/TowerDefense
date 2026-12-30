/**
 * Lightweight browser performance probe (works against dev or production preview).
 *
 *   node scripts/perf.mjs [--url=http://127.0.0.1:4174/] [--out=docs/evidence/perf.json]
 *
 * Measures navigation, first contentful paint, decoded/transferred resources, time to title,
 * time to campaign and time to a playable board (canvas visible). Not a lab-grade benchmark,
 * but useful for before/after comparisons on the same machine and browser.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const arg = (name, fallback) => {
  const hit = process.argv.find((value) => value.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = CANDIDATES.find((candidate) => existsSync(candidate));

const url = arg('url', 'http://127.0.0.1:4174/');
const out = arg('out', '');
const browser = await chromium.launch({ executablePath, headless: true, args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { level: 1 }).waitFor();
const titleReadyMs = Date.now() - t0;

const nav = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  const paints = performance.getEntriesByType('paint');
  const resources = performance.getEntriesByType('resource');
  const byType = {};
  let transfer = 0;
  let decoded = 0;
  for (const r of resources) {
    const type = r.initiatorType || 'other';
    byType[type] = byType[type] ?? { count: 0, transfer: 0, decoded: 0 };
    byType[type].count += 1;
    byType[type].transfer += r.transferSize || 0;
    byType[type].decoded += r.decodedBodySize || 0;
    transfer += r.transferSize || 0;
    decoded += r.decodedBodySize || 0;
  }
  return {
    domContentLoadedMs: n ? Math.round(n.domContentLoadedEventEnd) : null,
    loadMs: n ? Math.round(n.loadEventEnd) : null,
    fcpMs: paints.find((p) => p.name === 'first-contentful-paint')?.startTime ?? null,
    resources: resources.length,
    transferBytes: transfer,
    decodedBytes: decoded,
    byType,
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    debugBridge: typeof window.__FROSTFALL__ !== 'undefined',
    scripts: resources.filter((r) => r.initiatorType === 'script').map((r) => ({ name: r.name.split('/').pop(), transfer: r.transferSize, decoded: r.decodedBodySize })),
    styles: resources.filter((r) => r.initiatorType === 'link' || /\.css/.test(r.name)).map((r) => ({ name: r.name.split('/').pop(), transfer: r.transferSize, decoded: r.decodedBodySize })),
  };
});

const campaignStart = Date.now();
await page.getByRole('button', { name: /New Vigil/i }).first().click();
await page.getByRole('heading', { name: /Choose Your Vigil/i }).waitFor();
const campaignReadyMs = Date.now() - campaignStart;

const gameStart = Date.now();
await page.getByRole('button', { name: /Begin Vigil/i }).click();
await page.locator('.ff-game__board canvas').waitFor();
const gameReadyMs = Date.now() - gameStart;
await page.waitForTimeout(800);

const result = {
  generatedAt: new Date().toISOString(),
  url,
  viewport: '1440x900',
  titleReadyMs,
  campaignReadyMs,
  gameReadyMs,
  nav,
  errors,
};
console.log(JSON.stringify(result, null, 2));
if (out) {
  writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  console.log(`\nSaved ${out}`);
}
await browser.close();

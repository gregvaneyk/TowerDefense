/**
 * Captures the screenshot tour in docs/screenshots from the real app.
 * Start the dev server first (`npm run dev -- --port 4173`), then run `npm run screenshots`.
 * Uses a system Chrome/Chromium/Edge when available (override with CHROME_PATH or
 * PLAYWRIGHT_CHROMIUM_EXECUTABLE), otherwise falls back to Playwright's managed Chromium
 * (`npx playwright install chromium`). Works on Windows, Linux Mint and macOS.
 * The dev-only diagnostic bridge is required; run against `npm run dev`.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { platform } from 'node:os';
import { chromium } from 'playwright-core';

const candidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = candidates.find((candidate) => existsSync(candidate));
if (!CHROME && platform() === 'linux') {
  console.warn('No system Chromium found; trying Playwright-managed Chromium. If missing: npx playwright install chromium');
}

mkdirSync('docs/screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const state = () => page.evaluate(() => window.__FROSTFALL__.getState());
const shot = async (name) => {
  await page.waitForTimeout(180);
  await page.screenshot({ path: `docs/screenshots/${name}.png` });
  console.log('shot', name);
};
const boardBox = () => page.locator('.ff-game__board').boundingBox();
const cellPoint = async (cx, cy) => {
  const box = await boardBox();
  return {
    x: box.x + ((cx + 0.5) * 48 * box.width) / 1536,
    y: box.y + ((cy + 0.5) * 48 * box.height) / 864,
  };
};
const clickCell = async (cx, cy) => {
  const point = await cellPoint(cx, cy);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(150);
};
const placeAt = async (key, cx, cy) => {
  await page.keyboard.press(key);
  await clickCell(cx, cy);
};
const masterTower = async (cx, cy, masteryIndex = 0) => {
  await clickCell(cx, cy);
  await page.waitForTimeout(140);
  await page.locator('.ff-inspector__buy').click();
  await page.waitForTimeout(120);
  await page.locator('.ff-inspector__buy').click();
  await page.waitForTimeout(120);
  await page.locator('.ff-inspector__mastery-card').nth(masteryIndex).click();
  await page.waitForTimeout(170);
};

async function openTitle() {
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
}
async function beginVigil() {
  await page.getByRole('button', { name: /New Vigil/i }).first().click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Begin Vigil/i }).click();
  await page.waitForFunction(() => Boolean(window.__FROSTFALL__?.getState()));
  await page.waitForTimeout(900);
}

// ---- Title & campaign (fresh profile) ----
await openTitle();
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await shot('01-title');
await page.getByRole('button', { name: /New Vigil/i }).first().click();
await page.waitForTimeout(700);
await shot('02-campaign');

// ---- Gameplay: first watch, build and inspect ----
await page.getByRole('button', { name: /Begin Vigil/i }).click();
await page.waitForFunction(() => Boolean(window.__FROSTFALL__?.getState()));
await page.waitForTimeout(900);
await page.getByRole('button', { name: /Dismiss guidance/i }).click();
await page.waitForTimeout(300);
for (const [cx, cy] of [
  [9, 5],
  [14, 5],
  [21, 6],
  [24, 7],
]) {
  await placeAt('1', cx, cy);
}
await page.waitForTimeout(400);
await shot('03-game-prep');

// Inspector + mastery choice: grant a showcase purse, select a ranger, upgrade to tier III.
await page.evaluate(() => {
  window.__FROSTFALL__.getState().gold = 999_999;
});
await page.waitForTimeout(200);
await masterTower(9, 5, 0);
await clickCell(14, 5);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(150);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(350);
await shot('04-mastery-choice');
await page.locator('.ff-inspector__mastery-card').first().click();
await page.waitForTimeout(200);
await clickCell(21, 6);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(150);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(150);
await page.locator('.ff-inspector__mastery-card').first().click();
await page.waitForTimeout(200);
await clickCell(24, 7);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(150);
await page.locator('.ff-inspector__buy').click();
await page.waitForTimeout(150);
await page.locator('.ff-inspector__mastery-card').first().click();
await page.waitForTimeout(200);

// A mixed, fully mastered watch for the final battle.
await placeAt('2', 14, 6);
await masterTower(14, 6, 0);
await placeAt('6', 15, 6);
await masterTower(15, 6, 0);
await placeAt('5', 15, 7);
await masterTower(15, 7, 0);
await placeAt('4', 21, 7);
await masterTower(21, 7, 0);
await placeAt('3', 24, 8);
await masterTower(24, 8, 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Jump the live run to the final wave and fight the Hollow King.
await page.evaluate(() => {
  const s = window.__FROSTFALL__.getState();
  s.wave = 20;
  s.phase = 'prep';
  s.prepTimer = 20;
  s.prepDuration = 20;
  s.stats.wavesCleared = 19;
  s.stats.enemiesKilled = 312;
  s.stats.bossesSlain = 3;
  s.lives = 18;
  s.gold = 1460;
  s.enemies = [];
  s.spawnQueue = [];
  s.pendingStrikes = [];
});
await page.waitForTimeout(250);
await page.keyboard.press('Space');
await page.getByRole('button', { name: '3 times speed' }).click();
await page.waitForFunction(() => window.__FROSTFALL__.getState().enemies.some((e) => e.type === 'hollowKing'), null, { timeout: 30_000 });
await page.waitForTimeout(650);
const bossPoint = await page.evaluate(() => {
  const s = window.__FROSTFALL__.getState();
  const boss = s.enemies.find((e) => e.type === 'hollowKing');
  return boss ? { x: boss.x, y: boss.y } : null;
});
if (bossPoint) {
  const box = await boardBox();
  const px = box.x + (bossPoint.x / 1536) * box.width;
  const py = box.y + (bossPoint.y / 864) * box.height;
  await page.keyboard.press('w');
  await page.waitForTimeout(100);
  await page.mouse.click(px, py);
  await page.waitForTimeout(160);
  await page.keyboard.press('q');
  await page.waitForTimeout(100);
  await page.mouse.click(px, py);
  await page.waitForTimeout(160);
  await page.keyboard.press('e');
  await page.mouse.click(px, py); // harmless click on the battlefield
}
await page.getByRole('button', { name: '1 times speed' }).click();
await page.waitForTimeout(700);
await shot('05-boss-battle');
await page.waitForTimeout(900);
await shot('05b-boss-battle-late');

// ---- Field manual and settings ----
await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.getByRole('button', { name: /How to Play/i }).click();
await page.waitForTimeout(700);
await shot('06-field-manual');
await page.keyboard.press('Escape');
await page.waitForTimeout(350);
await page.getByRole('button', { name: /Settings/i }).first().click();
await page.waitForTimeout(700);
await shot('07-settings');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// ---- Results: victory then endless (a fresh profile so the unlock shows) ----
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await beginVigil();
await page.evaluate(() => {
  const s = window.__FROSTFALL__.getState();
  s.lives = 18;
  s.stats = {
    enemiesKilled: 348,
    bossesSlain: 4,
    leaks: 1,
    livesLost: 2,
    goldEarned: 18_750,
    goldSpent: 17_420,
    damageDealt: 418_900,
    towersBuilt: 12,
    wavesCleared: 19,
    score: 48_750,
  };
});
await page.evaluate(() => window.__FROSTFALL__.finish('victory'));
await page.waitForTimeout(900);
await shot('08-victory');
await page.getByRole('button', { name: /Continue into Endless/i }).click();
await page.waitForTimeout(700);
await page.evaluate(() => {
  const s = window.__FROSTFALL__.getState();
  s.stats.wavesCleared = 24;
  s.wave = 25;
  s.stats.score = 61_200;
  s.stats.enemiesKilled = 431;
  s.stats.bossesSlain = 5;
});
await page.evaluate(() => window.__FROSTFALL__.finish('endless'));
await page.waitForTimeout(900);
await shot('09-endless');

// Campaign after the first victory (unlocked second pass + records).
await page.getByRole('button', { name: /Return to Campaign/i }).click();
await page.waitForTimeout(900);
await shot('10-campaign-unlocked');

// The Deeper Dark: a profile that has held passes I–V opens on The Riven Sky.
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('frostfall.progress.v1') ?? '{}');
  for (const id of ['sundered', 'hollowcrown', 'drownedabbey', 'cinderforge']) {
    p.maps[id] = { cleared: { warden: true }, bestScore: { warden: 50_000 }, bestWave: 20, endlessBest: 0 };
  }
  localStorage.setItem('frostfall.progress.v1', JSON.stringify(p));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.getByRole('button', { name: /New Vigil/i }).first().click();
await page.waitForTimeout(800);
await shot('11-campaign-deeper-dark');
await page.getByRole('button', { name: /Begin Vigil/i }).click();
await page.waitForFunction(() => window.__FROSTFALL__?.getState()?.mapId === 'rivensky');
await page.waitForTimeout(1300);
await shot('12-riven-sky');

// The two other new passes, captured straight from their live first-watch state.
await page.evaluate(() => window.__FROSTFALL__.startGame('drownedabbey', 'warden'));
await page.waitForTimeout(1600);
await shot('13-drowned-abbey');
await page.evaluate(() => window.__FROSTFALL__.startGame('cinderforge', 'warden'));
await page.waitForTimeout(1600);
await shot('14-cinderforge');

await browser.close();
console.log('Done — screenshots written to docs/screenshots');

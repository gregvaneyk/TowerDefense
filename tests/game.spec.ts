import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end coverage for the real Frostfall app in Chrome.
 *
 * These tests drive the game through its actual UI (keyboard, pointer, buttons),
 * and use the read/diagnostic `window.__FROSTFALL__` bridge only to inspect live
 * state and to finish runs quickly for results/progression checks.
 */

type GameState = {
  mapId: string;
  difficulty: string;
  wave: number;
  phase: string;
  prepTimer: number;
  time: number;
  gold: number;
  lives: number;
  maxLives: number;
  endless: boolean;
  towers: Array<{
    id: number;
    type: string;
    level: number;
    mastery: string | null;
    targeting: string;
    cellX: number;
    cellY: number;
    totalSpent: number;
  }>;
  enemies: Array<{ id: number; type: string; alive: boolean }>;
  abilities: { nova: number; starfall: number; rally: number };
  rallyUntil: number;
  stats: { enemiesKilled: number; wavesCleared: number; score: number; livesLost: number };
};

const state = (page: Page): Promise<GameState> =>
  page.evaluate(() => (window as any).__FROSTFALL__.getState() as GameState);
const progress = (page: Page): Promise<any> => page.evaluate(() => (window as any).__FROSTFALL__.getProgress());
const savedRun = (page: Page): Promise<any> => page.evaluate(() => (window as any).__FROSTFALL__.getSavedRun());
const finish = (page: Page, outcome: 'victory' | 'defeat' | 'endless') =>
  page.evaluate((o) => (window as any).__FROSTFALL__.finish(o), outcome);

async function newGame(page: Page, options: { map?: RegExp; difficulty?: RegExp } = {}) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
  await page.getByRole('button', { name: /New Vigil/i }).first().click();
  await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();
  if (options.map) await page.getByRole('button', { name: options.map }).click();
  if (options.difficulty) await page.getByRole('radio', { name: options.difficulty }).click();
  await page.getByRole('button', { name: /Begin Vigil/i }).click();
  await expect(page.locator('.ff-game__board canvas')).toBeVisible();
  await page.waitForFunction(() => Boolean((window as any).__FROSTFALL__?.getState()));
  await page.waitForTimeout(250);
}

async function cellPoint(page: Page, cx: number, cy: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('.ff-game__board').boundingBox();
  if (!box) throw new Error('Board has no bounding box');
  return {
    x: box.x + ((cx + 0.5) * 48 * box.width) / 1536,
    y: box.y + ((cy + 0.5) * 48 * box.height) / 864,
  };
}

async function placeAt(page: Page, key: string, cx: number, cy: number) {
  await page.keyboard.press(key);
  const point = await cellPoint(page, cx, cy);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(160);
}

async function selectCell(page: Page, cx: number, cy: number) {
  const point = await cellPoint(page, cx, cy);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(200);
}

test.describe('Frostfall — browser end-to-end', () => {
  test('title, manual, settings and campaign selection', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
    await expect(page.getByText('The Last Bastion', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/Inspired by the classic Warcraft III custom tower-defense maps/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /New Vigil/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Continue Vigil/i })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Field manual opens, is keyboard-scrollable and closes with Escape.
    await page.getByRole('button', { name: /How to Play/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText("The warden's field guide");
    await page.getByRole('tab', { name: /Towers/i }).click();
    await expect(page.getByRole('dialog')).toContainText('Moonstalker');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Settings changes persist immediately.
    await page.getByRole('button', { name: /Settings/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const slider = page.locator('[role="dialog"] input[type="range"]').first();
    const before = await slider.inputValue();
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(150);
    expect(Number(await slider.inputValue())).toBe(Number(before) - 1);
    const savedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.settings.v1') ?? '{}'));
    expect(savedSettings.musicVolume).toBe(Number(before) - 1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Campaign selection: sealed passes, difficulty radio, begin.
    await page.getByRole('button', { name: /New Vigil/i }).first().click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();
    const pass1 = page.getByRole('button', { name: /Pass I — Frostgate Pass/ });
    const pass2 = page.getByRole('button', { name: /Pass II — The Sundered Reach/ });
    const pass3 = page.getByRole('button', { name: /Pass III — The Hollow Crown/ });
    await expect(pass1).toHaveAttribute('aria-pressed', 'true');
    await expect(pass2).toHaveClass(/ff-campaign-card--locked/);
    await expect(pass2).toHaveAttribute('aria-label', /Sealed — clear Frostgate Pass to unseal/);
    await expect(pass3).toHaveClass(/ff-campaign-card--locked/);
    // Clicking a sealed pass gives feedback but never selects it.
    await pass2.click();
    await expect(pass1).toHaveAttribute('aria-pressed', 'true');
    await expect(pass2).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('radio', { name: /Nightmare/ }).click();
    await expect(page.getByRole('radio', { name: /Nightmare/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: /Begin Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    const initial = await state(page);
    expect(initial.mapId).toBe('frostgate');
    expect(initial.difficulty).toBe('nightmare');
    expect(initial.wave).toBe(1);
    expect(initial.phase).toBe('prep');
    expect(errors).toEqual([]);
  });

  test('core loop: build, call wave, speed up, clear, autosave and resume', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await newGame(page);

    const initial = await state(page);
    expect(initial.gold).toBe(330);
    expect(initial.lives).toBe(20);
    await expect(page.locator('.ff-coach')).toBeVisible();
    await page.getByRole('button', { name: /Dismiss guidance/i }).click();
    await expect(page.locator('.ff-coach')).toHaveCount(0);
    expect((await progress(page)).tutorialSeen).toBe(true);

    // Four rangers at the top bend cover the whole first wave.
    for (const [cx, cy] of [
      [9, 5],
      [14, 5],
      [21, 6],
      [24, 7],
    ] as const) {
      await placeAt(page, '1', cx, cy);
    }
    let current = await state(page);
    expect(current.towers).toHaveLength(4);
    expect(current.towers.every((tower) => tower.type === 'ranger' && tower.level === 1)).toBe(true);
    expect(current.gold).toBe(50);

    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    current = await state(page);
    expect(current.phase).toBe('combat');
    expect(current.wave).toBe(1);
    expect(current.gold).toBeGreaterThan(50); // early-call bonus
    await page.getByRole('button', { name: '3 times speed' }).click();
    await expect(page.getByRole('button', { name: '3 times speed' })).toHaveAttribute('aria-pressed', 'true');

    await page.waitForFunction(() => (window as any).__FROSTFALL__.getState().stats.wavesCleared >= 1, null, { timeout: 90_000 });
    await page.waitForTimeout(350);
    current = await state(page);
    expect(current.lives).toBe(20);
    expect(current.wave).toBe(2);
    expect(current.phase).toBe('prep');
    expect(current.stats.enemiesKilled).toBeGreaterThanOrEqual(8);
    await page.screenshot({ path: 'test-results/wave-cleared.png' });

    // Autosave lands; reload offers Continue and restores the live watch.
    await page.waitForFunction(() => Boolean((window as any).__FROSTFALL__.getSavedRun()), null, { timeout: 8000 });
    const beforeReload = await state(page);
    await page.reload();
    await expect(page.getByRole('button', { name: /Continue Vigil/i })).toBeVisible();
    await page.getByRole('button', { name: /Continue Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    await page.waitForFunction(() => Boolean((window as any).__FROSTFALL__?.getState()));
    const resumed = await state(page);
    expect(resumed.towers).toHaveLength(4);
    expect(resumed.lives).toBe(beforeReload.lives);
    expect(resumed.wave).toBeGreaterThanOrEqual(2);
    expect(resumed.stats.wavesCleared).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('tower inspector: upgrades, mastery choice, targeting, abilities and selling', async ({ page }) => {
    await newGame(page);
    await placeAt(page, '1', 9, 5);
    await page.evaluate(() => {
      (window as any).__FROSTFALL__.getState().gold = 5000;
    });
    await page.waitForTimeout(160);

    await selectCell(page, 9, 5);
    await expect(page.locator('.ff-inspector')).toBeVisible();
    await expect(page.locator('.ff-inspector')).toContainText("Ranger's Roost");
    await expect(page.locator('.ff-inspector')).toContainText(/Targeting/i);

    await page.locator('.ff-inspector__buy').click();
    await page.waitForTimeout(160);
    expect((await state(page)).towers[0]).toMatchObject({ level: 2, mastery: null });
    await page.locator('.ff-inspector__buy').click();
    await page.waitForTimeout(160);
    expect((await state(page)).towers[0]).toMatchObject({ level: 3, mastery: null });

    // Level 3 presents two masteries; choosing one completes the tower.
    await expect(page.locator('.ff-inspector__mastery-card')).toHaveCount(2);
    await page.getByRole('button', { name: /Awaken Moonstalker mastery/i }).click();
    await page.waitForTimeout(180);
    expect((await state(page)).towers[0]).toMatchObject({ level: 4, mastery: 'a' });
    await expect(page.locator('.ff-inspector')).toContainText('Moonstalker');
    await expect(page.locator('.ff-inspector__buy')).toHaveCount(0);

    // F cycles targeting without opening a modal.
    await page.keyboard.press('f');
    await page.waitForTimeout(150);
    expect((await state(page)).towers[0].targeting).toBe('last');

    // Abilities: Q aims then casts on click; E is instant; W schedules Starfall.
    await page.keyboard.press('q');
    await expect(page.locator('.ff-dock')).toContainText('Choose a point on the field');
    const target = await cellPoint(page, 13, 8);
    await page.mouse.click(target.x, target.y);
    await page.waitForTimeout(220);
    let after = await state(page);
    expect(after.abilities.nova).toBeGreaterThan(20);
    expect(after.abilities.nova).toBeLessThanOrEqual(24);

    await page.keyboard.press('e');
    await page.waitForTimeout(220);
    after = await state(page);
    expect(after.abilities.rally).toBeGreaterThan(50);
    expect(after.rallyUntil).toBeGreaterThan(after.time);

    await page.keyboard.press('w');
    await page.waitForTimeout(120);
    await page.mouse.click(target.x, target.y);
    await page.waitForTimeout(900);
    after = await state(page);
    expect(after.abilities.starfall).toBeGreaterThan(35);

    // Select the tower again and sell it (70% refund).
    await selectCell(page, 9, 5);
    const sell = page.getByRole('button', { name: /^Sell Moonstalker/ });
    await expect(sell).toBeVisible();
    const goldBeforeSell = (await state(page)).gold;
    await sell.click();
    await page.waitForTimeout(220);
    after = await state(page);
    expect(after.towers).toHaveLength(0);
    expect(after.gold).toBeGreaterThan(goldBeforeSell);
  });

  test('pause freezes time; manual/settings round-trip; abandon needs confirmation', async ({ page }) => {
    await newGame(page);
    await page.keyboard.press('p');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText('Vigil Paused');
    const frozenA = await state(page);
    await page.waitForTimeout(600);
    const frozenB = await state(page);
    expect(frozenB.time).toBe(frozenA.time);
    await page.screenshot({ path: 'test-results/pause.png' });

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.waitForTimeout(450);
    expect((await state(page)).time).toBeGreaterThan(frozenB.time);

    // Pause → Field Manual → back to pause → Settings → back to pause → resume.
    await page.keyboard.press('p');
    await expect(page.getByRole('dialog')).toContainText('Vigil Paused');
    await page.getByRole('button', { name: /^Field Manual$/i }).click();
    await expect(page.getByRole('dialog')).toContainText("The warden's field guide");
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toContainText('Vigil Paused');
    await page.getByRole('button', { name: /^Settings$/i }).click();
    await expect(page.getByRole('dialog')).toContainText('Sound & comfort');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toContainText('Vigil Paused');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Abandon: pause → warning dialog → keep playing → confirm → campaign.
    await page.keyboard.press('p');
    await page.getByRole('button', { name: /Abandon to Campaign/i }).click();
    const confirm = page.locator('.ff-modal-backdrop--confirm');
    await expect(confirm).toContainText('Abandon the vigil?');
    await confirm.getByRole('button', { name: /Keep playing/i }).click();
    await expect(page.locator('.ff-modal-backdrop--confirm')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toContainText('Vigil Paused');
    await page.getByRole('button', { name: /Abandon to Campaign/i }).click();
    await page.locator('.ff-modal-backdrop--confirm').getByRole('button', { name: /Abandon vigil/i }).click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();
    expect(await savedRun(page)).toBeNull();
  });

  test('victory → endless → campaign unlock → map 2 → defeat → retry', async ({ page }) => {
    await newGame(page);
    await page.evaluate(() => {
      (window as any).__FROSTFALL__.getState().stats.score = 5432;
    });
    await finish(page, 'victory');
    await expect(page.getByRole('dialog')).toContainText(/The Gate Holds/i);
    await expect(page.getByRole('dialog')).toContainText('5,432');
    await expect(page.getByRole('dialog')).toContainText(/New pass unsealed — The Sundered Reach/i);
    await page.screenshot({ path: 'test-results/results-victory.png' });

    const afterWin = await progress(page);
    expect(afterWin.maps.frostgate.cleared.warden).toBe(true);
    expect(afterWin.maps.frostgate.bestScore.warden).toBe(5432);

    // Continue into Endless: same run, wave 21 prep.
    await page.getByRole('button', { name: /Continue into Endless/i }).click();
    await page.waitForFunction(() => (window as any).__FROSTFALL__?.getState()?.endless === true);
    let current = await state(page);
    expect(current.wave).toBe(21);
    expect(current.endless).toBe(true);
    expect(current.phase).toBe('prep');
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);

    await page.evaluate(() => {
      const s = (window as any).__FROSTFALL__.getState();
      s.stats.wavesCleared = 26;
      s.wave = 27;
      s.stats.score = 12345;
    });
    await finish(page, 'endless');
    await expect(page.getByRole('dialog')).toContainText(/Endless Night/i);
    await expect(page.getByRole('dialog')).toContainText('12,345');
    const afterEndless = await progress(page);
    expect(afterEndless.maps.frostgate.endlessBest).toBe(26);
    expect(afterEndless.maps.sundered.cleared.warden).toBeUndefined();
    await page.screenshot({ path: 'test-results/results-endless.png' });

    // Campaign: Pass II is now unsealed and starts The Sundered Reach.
    await page.getByRole('button', { name: /Return to Campaign/i }).click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();
    const pass2 = page.getByRole('button', { name: /Pass II — The Sundered Reach/ });
    await expect(pass2).toBeEnabled();
    await pass2.click();
    await page.getByRole('button', { name: /Begin Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    await page.waitForFunction(() => (window as any).__FROSTFALL__?.getState()?.mapId === 'sundered');
    current = await state(page);
    expect(current.mapId).toBe('sundered');
    expect(current.gold).toBe(320);
    await page.screenshot({ path: 'test-results/game-sundered.png' });

    // Defeat grade must not be an S, then Retry starts a fresh same-map run.
    await finish(page, 'defeat');
    await expect(page.getByRole('dialog')).toContainText(/The Light Falls/i);
    await expect(page.getByRole('dialog')).toContainText(/Mark of the Watch · Grade —/i);
    await page.screenshot({ path: 'test-results/results-defeat.png' });
    await page.getByRole('button', { name: /Retry the Vigil/i }).click();
    await page.waitForFunction(() => (window as any).__FROSTFALL__?.getState()?.phase === 'prep');
    current = await state(page);
    expect(current.mapId).toBe('sundered');
    expect(current.wave).toBe(1);
    expect(current.towers).toHaveLength(0);
    expect(current.gold).toBe(320);
  });

  test('settings: comfort switches, reduced-motion class, and reset progress', async ({ page }) => {
    await newGame(page);
    await finish(page, 'victory');
    await expect(page.getByRole('dialog')).toContainText(/The Gate Holds/i);
    await page.getByRole('button', { name: /Return to Campaign/i }).click();
    await page.getByRole('button', { name: /^Back$/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');

    await page.getByRole('button', { name: /Settings/i }).first().click();
    const reduced = page.getByRole('switch', { name: /^Reduced motion/ });
    await expect(reduced).toHaveAttribute('aria-checked', 'false');
    await reduced.click();
    await expect(reduced).toHaveAttribute('aria-checked', 'true');
    expect(await page.locator('.ff-app').evaluate((el) => el.classList.contains('motion-reduced'))).toBe(true);
    const savedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.settings.v1') ?? '{}'));
    expect(savedSettings.reducedMotion).toBe(true);

    // Reset is gated by one internal confirmation; after confirming, the profile is wiped.
    await page.getByRole('button', { name: /Reset progress/i }).click();
    const confirm = page.locator('.ff-modal-backdrop--confirm');
    await expect(confirm).toContainText('Erase all progress?');
    await confirm.getByRole('button', { name: /Erase everything/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const resetProgress = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.progress.v1') ?? '{}'));
    expect(resetProgress.maps.frostgate.cleared).toEqual({});
    expect(resetProgress.maps.frostgate.bestScore).toEqual({});
    // Settings survive a progress wipe.
    const afterResetSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.settings.v1') ?? '{}'));
    expect(afterResetSettings.reducedMotion).toBe(true);
  });
  test('six-pass archive: sealed deeper dark, unlock chain, Cinderforge → Riven Sky', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/');
    await page.getByRole('button', { name: /New Vigil/i }).first().click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();

    // Two pages of three passes; the Deeper Dark is sealed on a fresh profile.
    await expect(page.locator('.ff-campaign-page')).toHaveCount(2);
    await page.getByRole('button', { name: /The Deeper Dark: Passes IV–VI/ }).click();
    await expect(page.getByRole('button', { name: /Pass IV — The Drowned Abbey/ })).toHaveClass(/ff-campaign-card--locked/);
    await expect(page.getByRole('button', { name: /Pass V — Cinderforge/ })).toHaveClass(/ff-campaign-card--locked/);
    await expect(page.getByRole('button', { name: /Pass VI — The Riven Sky/ })).toHaveClass(/ff-campaign-card--locked/);
    const sealedStart = page.locator('.ff-campaign-start');
    await expect(sealedStart).toBeDisabled();
    await expect(sealedStart).toContainText('Pass Sealed');
    await page.getByRole('button', { name: /The First Watch: Passes I–III/ }).click();
    await expect(page.getByRole('button', { name: /Pass I — Frostgate Pass/ })).toHaveAttribute('aria-pressed', 'true');

    // Seed a profile with passes I–IV cleared: the campaign should open on the Deeper Dark with Cinderforge selected.
    await page.evaluate(() => {
      const progress: any = { version: 1, tutorialSeen: true, hasSeenManual: true, maps: {} };
      for (const id of ['frostgate', 'sundered', 'hollowcrown', 'drownedabbey']) {
        progress.maps[id] = { cleared: { warden: true }, bestScore: { warden: 50_000 }, bestWave: 20, endlessBest: 0 };
      }
      localStorage.setItem('frostfall.progress.v1', JSON.stringify(progress));
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
    await page.getByRole('button', { name: /New Vigil/i }).first().click();
    await expect(page.getByRole('button', { name: /The Deeper Dark: Passes IV–VI/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /Pass V — Cinderforge/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /Pass VI — The Riven Sky/ })).toHaveClass(/ff-campaign-card--locked/);
    // Clicking the sealed sixth pass leaves the valid Cinderforge selection in place.
    await page.getByRole('button', { name: /Pass VI — The Riven Sky/ }).click();
    await expect(page.getByRole('button', { name: /Pass V — Cinderforge/ })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: /Begin Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    await page.waitForFunction(() => (window as any).__FROSTFALL__?.getState()?.mapId === 'cinderforge');
    let current = await state(page);
    expect(current.mapId).toBe('cinderforge');
    expect(current.gold).toBe(400);
    expect(current.lives).toBe(26);
    expect(current.difficulty).toBe('warden');
    await page.screenshot({ path: 'test-results/game-cinderforge.png' });

    // Winning Cinderforge unlocks The Riven Sky and the campaign lands on it.
    await finish(page, 'victory');
    await expect(page.getByRole('dialog')).toContainText(/New pass unsealed — The Riven Sky/i);
    await page.getByRole('button', { name: /Return to Campaign/i }).click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /The Deeper Dark: Passes IV–VI/ })).toHaveAttribute('aria-pressed', 'true');
    const riven = page.getByRole('button', { name: /Pass VI — The Riven Sky/ });
    await expect(riven).toHaveAttribute('aria-pressed', 'true');
    await expect(riven).not.toHaveClass(/ff-campaign-card--locked/);
    await expect(page.getByRole('button', { name: /Begin Vigil/i })).toBeEnabled();

    await page.getByRole('button', { name: /Begin Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    await page.waitForFunction(() => (window as any).__FROSTFALL__?.getState()?.mapId === 'rivensky');
    current = await state(page);
    expect(current.mapId).toBe('rivensky');
    expect(current.gold).toBe(430);
    expect(current.lives).toBe(32);
    await page.screenshot({ path: 'test-results/game-rivensky.png' });
    expect(errors).toEqual([]);
  });

  test('corrupt saved run is rejected safely, preserved with recovery feedback, and a fresh run stays playable', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await newGame(page);
    // Let the autosave write a real run, then corrupt it in the exact way the independent review found:
    // a syntactically valid saved state with its `abilities` object removed.
    await page.waitForFunction(() => Boolean(localStorage.getItem('frostfall.run.v1')), null, { timeout: 8000 });
    const storedRaw = await page.evaluate(() => localStorage.getItem('frostfall.run.v1')!);
    const parsedStored = JSON.parse(storedRaw);
    delete parsedStored.state.abilities;
    const brokenRaw = JSON.stringify(parsedStored);
    // The running game autosaves on `pagehide`; install a one-shot init script so the corrupt
    // payload is what the next document actually boots with (same effect as a browser restart).
    await page.addInitScript((broken: string) => {
      localStorage.setItem('frostfall.run.v1', broken);
    }, brokenRaw);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
    // No broken Continue button; feedback explains what happened; the original is still in place.
    await expect(page.getByRole('button', { name: /Continue Vigil/i })).toHaveCount(0);
    const notice = page.locator('.ff-recovery');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Some saved data could not be read safely');
    await expect(notice).toContainText('abilities');
    await expect(notice).toContainText('preserved as a recovery backup');
    expect(await page.evaluate(() => localStorage.getItem('frostfall.run.v1'))).toBe(brokenRaw);
    const storedRecovery = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.recovery.run.v1') ?? '{}'));
    expect(storedRecovery.raw).toBe(brokenRaw);
    expect(storedRecovery.kind).toBe('run');

    // The recovery copy can be downloaded as JSON before dismissing the notice.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      notice.getByRole('button', { name: /Download recovery/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^frostfall-recovery-.*\.json$/);
    const downloadPath = await download.path();
    const downloaded = JSON.parse(await import('node:fs/promises').then((fs) => fs.readFile(downloadPath!, 'utf8')));
    expect(downloaded.format).toBe('frostfall-recovery');
    expect(downloaded.entries[0].raw).toBe(brokenRaw);

    await notice.getByRole('button', { name: /Dismiss recovery notice/i }).click();
    await expect(page.locator('.ff-recovery')).toHaveCount(0);

    // Starting a fresh vigil clears the live run key (after preserving the invalid copy) and is fully playable.
    await page.getByRole('button', { name: /New Vigil/i }).first().click();
    await page.getByRole('button', { name: /Begin Vigil/i }).click();
    await expect(page.locator('.ff-game__board canvas')).toBeVisible();
    await page.waitForFunction(() => Boolean((window as any).__FROSTFALL__?.getState()));
    expect((await state(page)).phase).toBe('prep');
    expect(await page.evaluate(() => localStorage.getItem('frostfall.recovery.run.v1') !== null)).toBe(true);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.recovery.run.v1') ?? '{}').raw)).toBe(brokenRaw);
    expect(errors).toEqual([]);
  });

  test('backup export/import: validation, cancel and confirmation, pre-import backup, restored campaign', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await newGame(page);
    await page.evaluate(() => {
      (window as any).__FROSTFALL__.getState().stats.score = 5432;
    });
    await finish(page, 'victory');
    await expect(page.getByRole('dialog')).toContainText(/The Gate Holds/i);
    await page.getByRole('button', { name: /Return to Campaign/i }).click();
    await expect(page.getByRole('heading', { name: /Choose Your Vigil/i })).toBeVisible();

    // Export from Settings (available on the campaign screen).
    await page.getByRole('button', { name: /^Settings$/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Backup & transfer');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: /Export backup/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^frostfall-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const backupPath = await download.path();
    const backupText = await import('node:fs/promises').then((fs) => fs.readFile(backupPath!, 'utf8'));
    const backupJson = JSON.parse(backupText);
    expect(backupJson.format).toBe('frostfall-backup');
    expect(backupJson.version).toBe(1);
    expect(backupJson.progress.maps.frostgate.cleared.warden).toBe(true);
    expect(backupJson.settings).toBeTruthy();
    expect(backupJson.savedRun).toBeNull(); // no active run while on the campaign screen
    await expect(dialog.locator('.ff-settings-backup-note')).toContainText(/Backup downloaded/i);

    // Wipe progress to prove import really restores it.
    await dialog.getByRole('button', { name: /Reset progress/i }).click();
    const resetConfirm = page.locator('.ff-modal-backdrop--confirm');
    await resetConfirm.getByRole('button', { name: /Erase everything/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');

    // Import invalid JSON first: clear error, no dialog, current data untouched.
    await page.getByRole('button', { name: /Settings/i }).first().click();
    const settings = page.locator('[role="dialog"]');
    await settings.locator('input[type="file"]').setInputFiles({
      name: 'not-a-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"something-else","version":1}'),
    });
    await expect(settings.getByRole('alert')).toContainText(/Import failed/i);
    await expect(settings.getByRole('alert')).toContainText(/Nothing was changed/i);
    await expect(page.locator('.ff-import-dialog')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('frostfall.progress.v1'))).toContain('"cleared":{}');

    // Valid import asks for confirmation; Cancel changes nothing.
    await settings.locator('input[type="file"]').setInputFiles({
      name: 'frostfall-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupText),
    });
    const confirmImport = page.locator('.ff-import-dialog');
    await expect(confirmImport).toBeVisible();
    await expect(confirmImport).toContainText('Replace your local data?');
    await expect(confirmImport).toContainText('1 / 6');
    await expect(confirmImport).toContainText('Frostgate Pass');
    await expect(confirmImport).toContainText('automatic copy of your current local data');
    // Cancel is focused by default and leaves everything alone.
    await expect(confirmImport.getByRole('button', { name: /Cancel — keep my data/i })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.ff-import-dialog')).toHaveCount(0);
    await expect(page.locator('[role="dialog"]')).toBeVisible(); // Settings remains open
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.progress.v1') ?? '{}').maps.frostgate.cleared)).toEqual({});

    // Valid import confirmed: replaces data, reloads, shows success and keeps a pre-import copy.
    await settings.locator('input[type="file"]').setInputFiles({
      name: 'frostfall-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupText),
    });
    await page.locator('.ff-import-dialog').getByRole('button', { name: /Replace my data with this backup/i }).click();
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Frostfall');
    await expect(page.locator('.ff-import-success')).toContainText(/Backup imported/i);
    await expect(page.locator('.ff-import-success')).toContainText(/automatic copy of your previous local data was kept/i);
    await page.locator('.ff-import-success').getByRole('button').click();
    await expect(page.locator('.ff-import-success')).toHaveCount(0);

    const preImport = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.preImportBackup.v1') ?? '{}'));
    expect(preImport.version).toBe(1);
    expect(preImport.raw['frostfall.progress.v1']).toBeTruthy();
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('frostfall.progress.v1') ?? '{}'));
    expect(restored.maps.frostgate.cleared.warden).toBe(true);
    expect(restored.maps.frostgate.bestScore.warden).toBe(5432);
    await expect(page.getByText(/Passes held/i)).toContainText('1 / 6');
    await page.getByRole('button', { name: /New Vigil/i }).first().click();
    await expect(page.getByRole('button', { name: /Pass II — The Sundered Reach/ })).toBeEnabled();
    expect(errors).toEqual([]);
  });
});

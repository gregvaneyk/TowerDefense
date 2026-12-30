import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { platform } from 'node:os';

/**
 * Cross-platform Playwright configuration.
 *
 * - On a developer machine, an installed Chrome/Edge/Firefox can be used via env vars or
 *   conventional paths (`PLAYWRIGHT_CHROMIUM_EXECUTABLE`, `CHROME_PATH`,
 *   `PLAYWRIGHT_FIREFOX_EXECUTABLE`, `FIREFOX_PATH`).
 * - If no system browser is found (e.g. a clean Linux CI runner), the Playwright-managed
 *   browser is used; CI installs it with `npx playwright install --with-deps chromium firefox`.
 * - WebKit is opt-in (`PW_WEBKIT=1`) because it is not available/needed on every host.
 */
const isWindows = platform() === 'win32';
const isMac = platform() === 'darwin';

function firstExisting(...candidates: Array<string | undefined>): string | undefined {
  return candidates.filter((value): value is string => Boolean(value)).find((candidate) => existsSync(candidate));
}

const chromiumPath = firstExisting(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.CHROME_PATH,
  isWindows ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : undefined,
  isWindows ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : undefined,
  isWindows ? 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' : undefined,
  isMac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined,
  isMac ? '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' : undefined,
  !isWindows && !isMac ? '/usr/bin/google-chrome' : undefined,
  !isWindows && !isMac ? '/usr/bin/google-chrome-stable' : undefined,
  !isWindows && !isMac ? '/usr/bin/chromium' : undefined,
  !isWindows && !isMac ? '/usr/bin/chromium-browser' : undefined,
  !isWindows && !isMac ? '/snap/bin/chromium' : undefined,
);

const firefoxPath = firstExisting(
  process.env.PLAYWRIGHT_FIREFOX_EXECUTABLE,
  process.env.FIREFOX_PATH,
  isWindows ? 'C:\\Program Files\\Mozilla Firefox\\firefox.exe' : undefined,
  isWindows ? 'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe' : undefined,
  isMac ? '/Applications/Firefox.app/Contents/MacOS/firefox' : undefined,
  !isWindows && !isMac ? '/usr/bin/firefox' : undefined,
  !isWindows && !isMac ? '/usr/bin/firefox-esr' : undefined,
  !isWindows && !isMac ? '/snap/bin/firefox' : undefined,
);

const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const projects = [
  {
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      ...desktop,
      ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
    },
  },
  {
    name: 'firefox',
    use: {
      ...devices['Desktop Firefox'],
      ...desktop,
      ...(firefoxPath ? { launchOptions: { executablePath: firefoxPath } } : {}),
    },
  },
];

if (process.env.PW_WEBKIT === '1') {
  projects.push({
    name: 'webkit',
    use: { ...devices['Desktop Safari'], ...desktop },
  });
}

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 120_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...desktop,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects,
  webServer: {
    command: 'npm run dev -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

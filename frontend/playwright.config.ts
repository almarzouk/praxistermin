import { defineConfig, devices } from '@playwright/test';

// The API and the web app are started here unless they already run (local dev).
// CI builds both, migrates and seeds a fresh database first (see .github/workflows/ci.yml).
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3320',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node --env-file-if-exists=.env dist/main.js',
      cwd: '../api',
      env: { LOGIN_RATE_LIMIT: '60' }, // the suite signs in more than ten times a minute
      url: 'http://localhost:4320/api/v1/health',
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: 'npx next start -p 3320',
      url: 'http://localhost:3320',
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
  ],
});

import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the REAL LMS API (not the old in-browser mock).
 *
 * Needs the API running on :3000 against the e2e database seeded by
 * elevity-hub-api `npm run e2e:seed` (which also writes ./e2e-fixtures.json):
 *
 *   # in elevity-hub-api
 *   DATABASE_NAME=elevity_hub_e2e E2E_FIXTURES_OUT=../elevity-hub-learner/e2e-fixtures.json npm run e2e:seed
 *   npm run build && npm run e2e:api
 *   (OP138: e2e:api starts it the CI way, with no Bunny keys and rate limits off. A plain
 *   `node dist/main.js` reads the local .env: video tests fail with 422 use_direct_upload
 *   and test files are uploaded to the DEV Bunny zone.)
 *   # in elevity-hub-learner
 *   npm run e2e:real
 *
 * The learner dev server proxies /api/v1 to :3000 keeping the Host header, so
 * the API resolves the tenant from <tenant>.localtest.me exactly as in production.
 * Tests share one seeded database, so they run one at a time.
 */
const PORT = Number(process.env['E2E_PORT'] ?? 4201);

export default defineConfig({
  testDir: './e2e-real',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-real' }]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx ng serve --host 0.0.0.0 --port ${PORT} --proxy-config proxy.conf.json`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 240_000,
  },
});

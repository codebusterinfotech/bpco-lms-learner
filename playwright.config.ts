import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests for the Module 1 auth surface.
 *
 * The app is served from two origins (tenant subdomain vs central), both mapped
 * to localhost via `*.localtest.me`. Tests drive the in-browser dev mock
 * (`enableMockApi: true`), so no real backend is required — see
 * `src/app/core/api/mock/mock-api.interceptor.ts` and `e2e/helpers.ts`.
 *
 *   npm run e2e            # headless, all projects
 *   npm run e2e:ui         # interactive UI mode
 *   npm run e2e:report     # open the last HTML report
 *
 * The `webServer` block boots `ng serve` on :4301 if it isn't already running
 * (`reuseExistingServer`), so `npm run e2e` works from a cold checkout.
 */

const PORT = Number(process.env['E2E_PORT'] ?? 4301);

export default defineConfig({
  testDir: './e2e',
  // Deterministic: assertions should never depend on wall-clock timing.
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  // Generous default — the mock adds a 450ms latency to every call and some
  // flows chain three of them across a cross-origin redirect.
  timeout: 30_000,
  expect: {
    timeout: 10_000,
    // Font hinting differs slightly across machines; allow a small drift so the
    // visual baselines aren't brittle while still catching real layout breaks.
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' },
  },

  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // No global baseURL — specs use absolute origins from e2e/helpers.ts because
    // the same run spans tenant, central, and a second tenant (globex).
    actionTimeout: 10_000,
  },

  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      // Mobile-only responsive specs run under the mobile project.
      // Visual snapshots were recorded on Windows (*-win32.png); CI runs Linux, so skip them there.
      testIgnore: process.env['CI'] ? ['**/*.mobile.spec.ts', '**/visual.spec.ts'] : '**/*.mobile.spec.ts',
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 5'] },
      testMatch: '**/*.mobile.spec.ts',
    },
  ],

  webServer: {
    command: `npm run e2e:serve -- --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: true,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});

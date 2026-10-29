import { test, expect } from '@playwright/test';
import { CENTRAL, TENANT } from './helpers';

// Browser tab + installed-app icon and name are ElevityHub's, same as the website
// (user 2026-10-29), on app. and on every workspace. Was the Angular default favicon
// and an orange "E" app icon named "Elevity Hub". Tab titles say "· ElevityHub".

for (const [where, origin] of [['app.', CENTRAL], ['workspace', TENANT]] as const) {
  test(`${where}: tab icon and app name are ElevityHub`, async ({ page, request }) => {
    await page.goto(`${origin}/login`);
    await expect(page).toHaveTitle('Sign in · ElevityHub');
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', 'icon.svg');
    await expect(page.locator('link[rel="icon"][sizes="32x32"]')).toHaveAttribute('href', 'favicon-32.png');
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'ElevityHub');

    const svg = await request.get(`${origin}/icon.svg`);
    expect(svg.ok()).toBe(true);
    expect(await svg.text()).toContain('#0F2B5B'); // ElevityHub navy, not the old orange

    for (const f of ['favicon.ico', 'favicon-16.png', 'favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon-512.png']) {
      expect((await request.get(`${origin}/${f}`)).ok(), f).toBe(true);
    }

    const manifest = await (await request.get(`${origin}/manifest.webmanifest`)).json();
    expect(manifest.name).toBe('ElevityHub');
    expect(manifest.short_name).toBe('ElevityHub');
  });
}

import { test, expect, Page } from '@playwright/test';
import { CENTRAL, TENANT, signInButton } from './helpers';

// Pre-login pages (app. and workspace subdomains) use the website look (user 2026-10-29):
// ElevityHub logo, Plus Jakarta Sans, orange #F97316 only for the main button, blue
// #2563EB links and checkbox. Accept-invite keeps the workspace color: covered in
// accept-invite.spec.ts ("Globex" blue button).

const ORANGE = 'rgb(249, 115, 22)';
const BLUE = 'rgb(37, 99, 235)';

const css = (page: Page, selector: string, prop: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

async function expectWebsiteLook(page: Page) {
  await expect(page.locator('.top-bar .wordmark')).toHaveText('ElevityHub');
  await expect(page.locator('.top-bar .wordmark-logo')).toHaveAttribute('src', 'elevityhub-icon.svg');
  await expect(page.locator('.page-footer')).toContainText('© 2026 ElevityHub');
  expect(await css(page, '.auth-shell', 'font-family')).toContain('Plus Jakarta Sans');
  await expect(signInButton(page)).toHaveCSS('background-color', ORANGE);
  await expect(page.getByRole('link', { name: 'Forgot password?' })).toHaveCSS('color', BLUE);
  expect(await css(page, 'input[type="checkbox"]', 'accent-color')).toBe(BLUE);
}

test.describe('Pre-login website look', () => {
  test('app. sign-in: logo, name, font, orange main button, blue links and checkbox', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await expectWebsiteLook(page);
    await expect(page.locator('img.brand-mark')).toHaveAttribute('src', 'elevityhub-icon.svg');
  });

  test('workspace sign-in: same website look, workspace name kept in the card', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await expectWebsiteLook(page);
    await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible();
  });

  test('app. forgot password: logo pill and orange main button', async ({ page }) => {
    await page.goto(`${CENTRAL}/forgot-password`);
    await expect(page.locator('.brand-pill img.brand-pill-mark')).toHaveAttribute('src', 'elevityhub-icon.svg');
    await expect(page.locator('.brand-pill')).toHaveText('ElevityHub');
    await expect(page.getByRole('button', { name: 'Send reset link' })).toHaveCSS('background-color', ORANGE);
  });
});

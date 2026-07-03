import { test, expect, type Page } from '@playwright/test';
import { TENANT, CENTRAL, ACCOUNTS, fillAndSubmitLogin } from './helpers';

/**
 * Tablet breakpoint guard (768px). This width sits exactly on the mobile/desktop
 * boundary (the auth media query is `max-width: 767px`), so 768 must render the
 * centered desktop card — not a stretched or broken in-between layout. Runs under
 * the desktop project with an overridden viewport (it is not a *.mobile spec).
 */
test.use({ viewport: { width: 768, height: 1024 } });

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

/** The auth card is centered and width-constrained, not stretched to the viewport. */
async function expectCenteredCard(page: Page): Promise<void> {
  const vw = 768;
  const box = await page.locator('.auth-card').first().boundingBox();
  expect(box, 'auth card should be present').not.toBeNull();
  if (!box) return;
  expect(box.width, 'card should not stretch full width').toBeLessThan(vw - 120);
  const leftGap = box.x;
  const rightGap = vw - (box.x + box.width);
  // Roughly centered — symmetric side gutters.
  expect(Math.abs(leftGap - rightGap)).toBeLessThan(24);
}

test.describe('Tablet layout (768px)', () => {
  test('tenant login renders a centered card', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible();
    await expectCenteredCard(page);
    await expectNoHorizontalScroll(page);
  });

  test('reset password renders a centered card', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await expectCenteredCard(page);
    await expectNoHorizontalScroll(page);
  });

  test('the wide workspace-picker card stays centered', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
    await expect(page.getByRole('heading', { name: 'Choose your workspace' })).toBeVisible();
    await expectCenteredCard(page);
    await expectNoHorizontalScroll(page);
  });

  test('the authenticated shell has no horizontal overflow', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    await expectNoHorizontalScroll(page);
  });
});

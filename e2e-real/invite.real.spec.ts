// e2e-real/invite.real.spec.ts — accept-invite modes against the real API (DEC-23).
import { expect, test } from '@playwright/test';
import { fx, origin } from './fixtures';

test.describe('Accept invite', () => {
  test('someone who already has a login accepts with that password', async ({ page }) => {
    await page.goto(`${origin()}/accept-invite?token=${fx.invites.existing}`);
    await expect(page.getByRole('heading', { name: 'Sign in to accept' })).toBeVisible();
    await expect(page.locator('#invite-confirm')).toHaveCount(0);

    await page.locator('#invite-password').fill('NotMine@12345');
    await page.getByRole('button', { name: 'Accept invite' }).click();
    await expect(page.getByText('That password is not correct.')).toBeVisible();

    await page.locator('#invite-password').fill(fx.users.otherAdmin.password);
    await page.getByRole('button', { name: 'Accept invite' }).click();
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('a brand-new person sets a password', async ({ page }) => {
    await page.goto(`${origin()}/accept-invite?token=${fx.invites.fresh}`);
    await expect(page.getByRole('heading', { name: 'Set your password' })).toBeVisible();
    await page.locator('#invite-password').fill(fx.users.newbie.password);
    await page.locator('#invite-confirm').fill(fx.users.newbie.password);
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('someone invited as workspace admin lands in the admin app (GL-19)', async ({ page }) => {
    // The admin app is a separate build; this dev server would answer /admin with the learner
    // app (which goes back to /), so stand in for it to see where the browser was sent.
    await page.route(/\/admin\/?$/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Admin app</h1>' }));
    await page.goto(`${origin()}/accept-invite?token=${fx.invites.admin}`);
    await page.locator('#invite-password').fill('NewAdmin@12345');
    await page.locator('#invite-confirm').fill('NewAdmin@12345');
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('heading', { name: 'Admin app' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/admin');
  });
});

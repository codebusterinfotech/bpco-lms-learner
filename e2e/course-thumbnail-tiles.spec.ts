import { test, expect, Page } from '@playwright/test';
import { TENANT, loginTenant } from './helpers';

/**
 * LF50 (user 2026-11-09, 1a): the small square tiles show the course's square thumbnail;
 * with no thumbnail they show the cover (cut to a square), and with neither the gradient.
 * Tiles: Home "Due and overdue" / "Not started yet" (desktop, LF49 names) and the course page header on phones.
 * Mock data: DPDPA has a square thumbnail; Ethics (onboarding) has only a cover; InfoSec has neither.
 */

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
/** Serve the mock covers locally so the test never depends on the network. */
const serveCovers = (page: Page) =>
  page.route('**/picsum.photos/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG_1PX }));
const tileImg = (page: Page, section: string, title: string) =>
  page.locator('section.sec', { has: page.getByRole('heading', { name: new RegExp(`^${section}`) }) })
    .locator('a.due-row, a.en-card', { hasText: title }).locator('.tile img');

test.describe('Square tiles use the square thumbnail (LF50)', () => {
  test('Home: thumbnail when there is one, cover when not, gradient when neither', async ({ page }) => {
    await serveCovers(page);
    await loginTenant(page);
    await expect(tileImg(page, 'Due and overdue', 'Data Privacy')).toHaveAttribute('src', /^data:image\/svg\+xml/);
    await expect(tileImg(page, 'Not started yet', 'Code of Conduct')).toHaveAttribute('src', /picsum\.photos\/seed\/ethics-cover/);
    // InfoSec (overdue) is "Your next step" now: a big card on its gradient, no cover photo.
    await expect(page.getByTestId('next-step')).toContainText('Information Security');
    await expect(page.getByTestId('next-step').locator('img')).toHaveCount(0);
  });

  test('Home: a square thumbnail that fails to load falls back to the cover', async ({ page }) => {
    await serveCovers(page);
    // Break the thumbnail only: the tile must then show the course cover.
    await page.addInitScript(() => {
      const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        set(v: string) { desc.set!.call(this, v.startsWith('data:image/svg+xml') ? 'http://127.0.0.1:9/broken.png' : v); },
        get() { return desc.get!.call(this); },
      });
    });
    await loginTenant(page);
    await expect(tileImg(page, 'Due and overdue', 'Data Privacy')).toHaveAttribute('src', /picsum\.photos\/seed\/dpdpa-cover/);
  });

  test('Phone course page: the header tile shows the square thumbnail', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await serveCovers(page);
    await loginTenant(page);
    await page.goto(`${TENANT}/courses/enr-dpdpa`);
    await expect(page.locator('.m-tile img')).toHaveAttribute('src', /^data:image\/svg\+xml/);
  });
});

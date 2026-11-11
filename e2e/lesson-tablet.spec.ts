import { test, expect, type Page } from '@playwright/test';
import { TENANT, loginTenant } from './helpers';

/**
 * Lesson page on tablets (768-1023px) uses the phone layout: no app sidebar,
 * the outline opens from the drawer button, the lesson gets the full width.
 * From 1024px the desktop layout (sidebar + outline pane + lesson) stays.
 * The quiz page is not part of this change and keeps its sidebar on tablets.
 * Runs under the desktop project with overridden viewports (not a *.mobile spec).
 */

const COURSE = 'enr-dpdpa';
const TEXT_LESSON = 'les-2';
const QUIZ_LESSON = 'les-13';
const lessonUrl = (id: string) => `${TENANT}/courses/${COURSE}/lessons/${id}`;

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

for (const width of [768, 820, 1023]) {
  test(`lesson page at ${width}px uses the phone layout at full width`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await loginTenant(page);
    await page.goto(lessonUrl(TEXT_LESSON));

    const mobile = page.locator('.ls-mobile');
    await expect(mobile).toBeVisible();
    await expect(page.locator('.ls-desktop')).toHaveCount(0);
    await expect(page.locator('.sidebar')).toBeHidden();
    expect((await mobile.boundingBox())?.width).toBe(width);
    await expectNoHorizontalScroll(page);

    await page.getByRole('button', { name: 'Open curriculum' }).click();
    await expect(page.getByRole('dialog', { name: 'Course curriculum' })).toBeVisible();
  });
}

test('lesson page at 1024px keeps the desktop layout', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await loginTenant(page);
  await page.goto(lessonUrl(TEXT_LESSON));

  await expect(page.locator('.ls-desktop')).toBeVisible();
  await expect(page.locator('.ls-pane')).toBeVisible();
  await expect(page.locator('.sidebar')).toBeVisible();
  await expect(page.locator('.ls-mobile')).toHaveCount(0);
});

test('quiz page at 820px keeps the sidebar (not part of the lesson change)', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await loginTenant(page);
  await page.goto(`${lessonUrl(QUIZ_LESSON)}/quiz`);

  await expect(page.locator('.shell')).not.toHaveClass(/shell--lesson/);
  await expect(page.locator('.sidebar')).toBeVisible();
});

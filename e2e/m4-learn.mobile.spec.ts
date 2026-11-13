import { test, expect } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant, expectLibraryHome } from './helpers';

/**
 * Module 4 — mobile (Pixel 5) learner flows. Covers the mobile-only chrome:
 * the "Pick up where you left off" hero, the bottom tab bar, and the immersive
 * lesson's curriculum drawer + Overview info-sheet. Runs under the
 * chromium-mobile project (this file matches *.mobile.spec.ts).
 */

const COURSE = 'enr-dpdpa';
const lessonUrl = (id: string) => `${TENANT}/courses/${COURSE}/lessons/${id}`;

test.describe('M4 mobile · Library + bottom nav', () => {
  test('library home renders and the bottom tab routes to Courses', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expectLibraryHome(page);
    // LF49: "Your next step" replaced the "Pick up where you left off" hero (the overdue course here).
    await expect(page.getByTestId('next-step')).toContainText('Your next step');

    await page.getByRole('link', { name: 'Courses', exact: true }).click();
    await expect(page).toHaveURL(`${TENANT}/courses`);
    await expect(page.getByRole('heading', { name: 'My Courses' })).toBeVisible();
  });
});

test.describe('M4 mobile · Immersive lesson chrome', () => {
  test('the curriculum drawer opens the module tree', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-6')); // gallery lesson (immersive)

    await page.getByRole('button', { name: 'Open curriculum' }).click();
    await expect(page.getByText('Foundations of Data Privacy').first()).toBeVisible();
    await expect(page.getByText('Data Principal Rights').first()).toBeVisible();
  });

  test('toggling a module only collapses it; picking a lesson closes the drawer', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-6'));

    await page.getByRole('button', { name: 'Open curriculum' }).click();
    const drawer = page.getByRole('dialog', { name: 'Course curriculum' });
    await expect(drawer).toBeVisible();

    // Regression: the drawer body used to close on ANY click, so tapping a module
    // header's collapse chevron dismissed the whole sheet. It must only toggle the
    // module — the drawer stays open.
    const modHead = drawer.locator('.mod-head').nth(1);
    await modHead.click(); // expand a second module
    await expect(drawer).toBeVisible();
    await modHead.click(); // collapse it again
    await expect(drawer).toBeVisible();

    // Picking an actual lesson navigates and closes the drawer.
    await drawer.locator('a.lrow').first().click();
    await expect(drawer).toBeHidden();
  });

  test('the info button opens the Overview bottom-sheet', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-6'));

    await page.getByRole('button', { name: 'Lesson info' }).click();
    const sheet = page.getByRole('dialog', { name: 'Lesson details' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Lesson details' })).toBeVisible();
    await expect(sheet.getByText('Duration')).toBeVisible();
  });
});

test.describe('M4 mobile · Gallery navigation (regression)', () => {
  test('next advances the slide + counter on mobile too', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-6'));

    const counter = page.locator('.gal-counter');
    await expect(counter).toContainText('1 / 6');
    await page.locator('.gal-arrow--r').click();
    await expect(counter).toContainText('2 / 6');
  });
});

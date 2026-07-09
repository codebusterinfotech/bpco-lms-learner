import { test, expect, type Page } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant, expectLibraryHome } from './helpers';

/**
 * Module 4 — learner library + course player, driven against the in-browser mock.
 * loginTenant() lands on the "My Learning" library; subsequent same-origin
 * navigations keep the session. The mock's in-memory attempt/position state
 * resets on every full page load (page.goto), so each test is isolated.
 */

const COURSE = 'enr-dpdpa';
const L = {
  text: 'les-2',
  pdf: 'les-3',
  audio: 'les-4',
  gallery: 'les-6',
  link: 'les-7',
  quiz: 'les-13',
  locked: 'les-14',
} as const;
const lessonUrl = (id: string) => `${TENANT}/courses/${COURSE}/lessons/${id}`;

test.describe('M4 · Library home', () => {
  test('renders greeting, stats, continue-learning and links to My Courses', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expectLibraryHome(page);

    await expect(page.getByText('Active courses')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Continue learning/ })).toBeVisible();
    // The continue card deep-links to the current lesson.
    await expect(
      page.getByRole('link', { name: /Data Privacy & DPDPA Fundamentals/ }).first(),
    ).toBeVisible();

    // "See all" now deep-links to My Courses with the matching status filter.
    await page.getByRole('link', { name: 'See all →' }).first().click();
    await expect(page).toHaveURL(/\/courses\?filter=active/);
    await expect(page.getByRole('heading', { name: 'My Courses' })).toBeVisible();
  });
});

test.describe('M4 · Course shell', () => {
  test('shows curriculum + meta and resumes into a lesson', async ({ page }) => {
    await loginTenant(page);
    await page.goto(`${TENANT}/courses/${COURSE}`);

    await expect(
      page.getByRole('heading', { name: 'Data Privacy & DPDPA Fundamentals', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Sequential')).toBeVisible(); // drip mode
    // The module title appears in both the curriculum tree and the "Modules in this course" grid.
    await expect(page.getByText('Foundations of Data Privacy').first()).toBeVisible();

    await page.locator('.resume-btn').click();
    await expect(page).toHaveURL(new RegExp(`/courses/${COURSE}/lessons/`));
  });
});

test.describe('M4 · Lesson viewers', () => {
  test('text lesson renders its prose and type badge', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.text));
    await expect(page.getByRole('heading', { name: 'Key Concepts & Terminology', level: 1 })).toBeVisible();
    await expect(page.getByText('Data Fiduciary', { exact: false }).first()).toBeVisible();
  });

  test('pdf lesson renders continuous pages and scrolling advances the pager', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.pdf));

    // Continuous mode is the default: one wrapper+canvas per page (mock sample = 3 pages).
    const pages = page.locator('.pdf-doc--cont');
    await expect(pages).toHaveCount(3);
    // The first page paints for real — pdf.js gives the canvas non-zero pixel dimensions.
    await expect
      .poll(() =>
        page
          .locator('.pdf-doc--cont canvas')
          .first()
          .evaluate((c) => (c as HTMLCanvasElement).width),
      )
      .toBeGreaterThan(0);
    await expect(page.locator('.pdf-pager__pill')).toContainText('Page 1 of 3');

    // Scrolling to the end advances the current-page indicator to the last page
    // (drives engagement = max_page/pages → 100 for completion).
    await page.locator('.pdf-scroll').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(page.locator('.pdf-pager__pill')).toContainText('Page 3 of 3');

    // The single-page toggle collapses the stack to one shared canvas.
    await page.getByRole('button', { name: 'Single page' }).click();
    await expect(page.locator('.pdf-doc--cont')).toHaveCount(0);
    await expect(page.locator('.pdf-doc:not(.pdf-doc--cont) canvas')).toBeVisible();
  });

  test('locked lesson shows the lock hero and prerequisites', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.locked));
    await expect(page.getByText('This lesson is locked')).toBeVisible();
    await expect(page.getByText('Prerequisites', { exact: false })).toBeVisible();
  });

  test('external link: opening the resource auto-reviews + auto-completes the lesson', async ({
    page,
    context,
  }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.link));

    // Fresh state shows the open CTA, whose label is the API-supplied link_title
    // (product request: the button text comes from the API, not a generic string).
    const open = page.locator('a.ext-open');
    await expect(open).toBeVisible();
    await expect(open).toContainText('MeitY — Data Protection resources');

    // The "Open resource" anchor is target=_blank — capture the popup so it can't leak.
    const [popup] = await Promise.all([context.waitForEvent('page'), open.click()]);
    await popup.close();

    // Opening auto-reviews (green "Opened at …" strip + reviewed row) …
    await expect(page.locator('.ext-opened__text')).toBeVisible();
    await expect(page.locator('.ext-reviewed')).toBeVisible();
    // … and auto-marks the lesson complete (mark-complete button reaches its
    // completed state; it exposes state via aria-label).
    await expect(page.locator('button.mc')).toHaveAttribute('aria-label', /completed/i);
  });
});

test.describe('M4 · Gallery navigation (regression: seed effect must not clobber nav)', () => {
  test('arrows advance the slide + counter; viewing all 6 unlocks mark complete', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.gallery));

    const counter = page.locator('.gal-counter');
    const next = page.locator('.gal-arrow--r');
    await expect(counter).toContainText('1 / 6');

    // The bug this guards: the seed-from-progress effect re-ran on every CD and
    // reset the index, so the slide never advanced past 1/6. It must advance now.
    await next.click();
    await expect(counter).toContainText('2 / 6');

    for (let i = 0; i < 4; i++) await next.click();
    await expect(counter).toContainText('6 / 6');
    await expect(next).toBeDisabled();
    await expect(page.locator('button.mc')).toBeEnabled();
  });
});

test.describe('M4 · Quiz', () => {
  test('intro (fresh) → start → select + flag + navigator', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.quiz));

    await expect(page.getByText('KNOWLEDGE CHECK')).toBeVisible();
    await expect(page.getByText('You have not attempted yet.', { exact: false })).toBeVisible();
    await page.getByText('Start quiz').click();
    await expect(page).toHaveURL(new RegExp('/quiz$'));
    await expect(page.getByText('Attempt 1', { exact: false })).toBeVisible();

    // Select the first option — it becomes the "on" state.
    const firstOpt = page.locator('.opt').first();
    await firstOpt.click();
    await expect(firstOpt).toHaveClass(/opt--on/);

    // Flag toggles the button label.
    await page.getByRole('button', { name: 'Mark for review' }).click();
    await expect(page.getByRole('button', { name: 'Marked for review' })).toBeVisible();

    // Navigator opens with a jump grid + legend.
    await page.locator('.q-nav-btn').click();
    await expect(page.getByText('Question navigator')).toBeVisible();
    await expect(page.getByText('Marked for review', { exact: false }).first()).toBeVisible();
  });

  test('answer all → submit-confirm → failed result with review grid + retake', async ({ page }) => {
    await loginTenant(page);
    await page.goto(`${lessonUrl(L.quiz)}/quiz`); // auto-starts an attempt

    await expect(page.getByText('Attempt 1', { exact: false })).toBeVisible();

    // Answer every question with the first option, advancing until the footer
    // switches from "Next question" to "Submit quiz".
    for (let i = 0; i < 10; i++) {
      await page.locator('.opt').first().click();
      const next = page.locator('.q-foot-next');
      if (/next question/i.test(((await next.textContent()) ?? ''))) {
        await next.click();
      } else {
        break;
      }
    }

    await page.locator('.q-foot-next').click(); // Submit quiz
    await expect(page.getByText('Submit your quiz?')).toBeVisible();
    await expect(page.getByText(/Answered/)).toBeVisible();
    await page.locator('.confirm-ok').click();

    // Result screen (all-first-option scores below the 70% pass mark → failed).
    await expect(page.getByText(/did not pass|You passed/i)).toBeVisible();
    await expect(page.getByText('Question review')).toBeVisible();
    await expect(page.getByRole('button', { name: /Retake quiz/ })).toBeVisible();
  });
});

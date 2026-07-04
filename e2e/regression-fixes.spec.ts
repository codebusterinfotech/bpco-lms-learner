import { test, expect } from '@playwright/test';
import { TENANT, loginTenant } from './helpers';

/**
 * Regression guards for the live-QA fixes made on demo.dev (2026-07-04/05).
 *
 * These reproduce, against the in-browser mock, the exact defects the user hit on
 * the deployed backend — so they can't silently come back. The mock was made
 * faithful to the live contract where it previously wasn't (the DPDPA quiz now
 * hides correct answers, so the grader withholds `is_correct` just like the live
 * API; see src/app/core/api/mock/learner-fixtures.ts).
 */

const COURSE = 'enr-dpdpa';
const lessonUrl = (id: string) => `${TENANT}/courses/${COURSE}/lessons/${id}`;
const QUIZ = 'les-13'; // DPDPA quiz lesson (bank quiz-dpdpa, show_correct_answers:false)
const COMPLETED_TEXT = 'les-2'; // a pre-completed text lesson (mid-course, has a next)

test.describe('Regression · quiz scoring when correct answers are hidden', () => {
  test('a right answer counts as Correct even though the API withholds is_correct', async ({
    page,
  }) => {
    await loginTenant(page);
    await page.goto(`${lessonUrl(QUIZ)}/quiz`); // auto-starts an attempt
    await expect(page.getByText('Attempt 1', { exact: false })).toBeVisible();

    // Answer every question with its first option, then submit. The DPDPA bank's
    // first option is the correct one on several questions (e.g. the acronym Q),
    // so this deterministically scores a few right (a non-zero score).
    for (let i = 0; i < 12; i++) {
      await page.locator('.opt').first().click();
      const next = page.locator('.q-foot-next');
      if (/next question/i.test((await next.textContent()) ?? '')) {
        await next.click();
      } else {
        break;
      }
    }
    await page.locator('.q-foot-next').click(); // Submit quiz → opens the confirm
    await expect(page.getByText('Submit your quiz?')).toBeVisible();
    await page.locator('.confirm-ok').click();

    // The BUG: the breakdown read the gated `is_correct` (withheld by this quiz),
    // so a real non-zero score rendered as "0 correct / all incorrect". After the
    // fix, right/wrong derives from points_earned/points_possible.
    await expect(page.getByText('Question review')).toBeVisible();
    const rightTiles = await page.locator('.qr-tile--right').count();
    expect(rightTiles).toBeGreaterThan(0); // at least one question marked correct
    // The "Correct" stat (targeted via its icon so it doesn't also match
    // "Incorrect") must report the same non-zero count as the review tiles.
    const correctStat = page.locator('.qr-stat').filter({ has: page.locator('.is-correct') });
    await expect(correctStat).toContainText(`${rightTiles} /`);
  });
});

test.describe('Regression · lesson footer', () => {
  test('a completed lesson shows a single "Completed" status, not a duplicate "Next"', async ({
    page,
  }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(COMPLETED_TEXT));

    const mark = page.locator('button.mc');
    await expect(mark).toBeVisible();
    // The mark-complete button is a terminal "Completed" pill — it must NOT
    // relabel to "Next lesson →" (that duplicated the dedicated Next nav card).
    await expect(mark).toContainText('Completed');
    await expect(mark).not.toContainText('Next lesson');

    // Exactly one forward navigation: the dedicated Next card.
    await expect(page.locator('.ls-navcard--next')).toBeVisible();

    // The action row is a 3-column grid so the centre button is truly centred
    // regardless of the side cards' widths (was flex + margin-left:auto).
    await expect(page.locator('.ls-actionrow')).toHaveCSS('display', 'grid');
  });
});

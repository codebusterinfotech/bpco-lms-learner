import { test, expect, Page } from '@playwright/test';
import { TENANT, loginTenant } from './helpers';

/**
 * LF59 (user 2026-11-09, a): every progress "X of Y" counts required lessons, like the percent.
 * A course with optional lessons says "required lessons"; the course size ("N lessons") still
 * counts every lesson. Mock data: DPDPA has one optional lesson.
 */
const COURSE = 'enr-dpdpa';
const fraction = /^(\d+) of (\d+) required lessons$/;
const numbers = async (text: string) => {
  const m = text.trim().replace(/\s+/g, ' ').match(fraction);
  expect(m, `"${text}" should read "X of Y required lessons"`).not.toBeNull();
  return [Number(m![1]), Number(m![2])];
};
const firstLessonId = async (page: Page) =>
  (await page.locator('a[href*="/lessons/"]').first().getAttribute('href'))!.split('/lessons/')[1];

test('LF59 Home, course page and lesson page show the same required-lesson progress', async ({ page }) => {
  await loginTenant(page);
  const home = await numbers(await page.locator('.cl-lessons').first().innerText());

  await page.goto(`${TENANT}/courses/${COURSE}`);
  const course = await numbers(await page.locator('.prog-frac').first().innerText());
  expect(course).toEqual(home);

  await page.goto(`${TENANT}/courses/${COURSE}/lessons/${await firstLessonId(page)}`);
  const lesson = await numbers(await page.locator('.ls-pane-prog-frac').first().innerText());
  expect(lesson).toEqual(home);
});

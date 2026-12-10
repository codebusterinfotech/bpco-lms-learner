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
  test('renders greeting, next step, stats, deadlines and links to My Courses', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expectLibraryHome(page);

    await expect(page.getByText('Active courses')).toBeVisible();
    // LF49: the overdue course is "Your next step" and opens its resume lesson.
    const next = page.getByTestId('next-step');
    await expect(next).toContainText('overdue by');
    await expect(next).toHaveAttribute('href', /\/courses\/enr-infosec\/lessons\//);
    await expect(page.getByTestId('home-line')).toContainText('1 course is overdue.');
    // Deadlines come next; the in-progress DPDPA course shows there, not twice.
    await expect(page.getByRole('heading', { name: /Due and overdue/ })).toBeVisible();
    // Course cards only (.sec): the charts row repeats course names on purpose (LF49 review, 2026-11-14).
    await expect(page.locator('.sec').getByRole('link', { name: /Data Privacy & DPDPA Fundamentals/ })).toHaveCount(1);

    // "See all" deep-links to My Courses with the matching filter.
    await page.getByRole('link', { name: 'See all →' }).first().click();
    await expect(page).toHaveURL(/\/courses\?filter=overdue/);
    await expect(page.getByRole('heading', { name: 'My Courses' })).toBeVisible();
  });
});

test.describe('M4 · Library home (LF21)', () => {
  test('LF21 shows real "Time spent" and no streak or estimate wording', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expectLibraryHome(page);
    // Mock home sends time_spent_seconds = 12000 → 3h 20m of tracked lesson time.
    await expect(page.getByTestId('time-spent')).toHaveText('3h 20m');
    await expect(page.getByText('Time spent', { exact: true })).toHaveAttribute(
      'title',
      'Time you have spent with lessons open, across all your courses.',
    );
    await expect(page.getByText('Time invested')).toHaveCount(0);
    await expect(page.getByText(/streak/i)).toHaveCount(0);
  });

  // LF49 review (user 2026-11-14): Home has charts and quiz results, not empty space.
  test('LF49 Home shows My progress, the activity chart, progress by course and recent quiz results', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expectLibraryHome(page);
    const prog = page.getByTestId('my-progress');
    await expect(prog).toContainText('My progress');
    await expect(prog).toContainText(/\d+ of \d+ lessons done/);

    const act = page.getByTestId('activity-chart');
    await expect(act.locator('.bar-col')).toHaveCount(8);
    await expect(act).toContainText('2 lessons finished this week'); // mock: this week = 2
    await expect(act).toContainText('3 weeks in a row');              // mock: last three weeks 3, 4, 2
    await expect(act.locator('.bar-col--now')).toContainText('This wk');

    const cp = page.getByTestId('course-progress');
    await expect(cp.locator('.cp-row').first()).toBeVisible();
    await expect(cp.locator('.cp-bar--od')).toHaveCount(1); // the overdue Information Security course

    const qr = page.getByTestId('quiz-results');
    await expect(qr).toContainText('Avg best 78%');
    await expect(qr.locator('.qr-row')).toHaveCount(2);
    await expect(qr.locator('.qr-row').first()).toContainText('Passed');
    await expect(qr.locator('.qr-row').nth(1)).toContainText('Not passed');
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
    // OP206: this mock lesson is completed, so it reopens at its saved page (3). The pill shows
    // page 1 for a moment before that one-time jump, so wait until the box has really scrolled.
    const pill = page.locator('.pdf-pager__pill');
    const box = page.locator('.pdf-scroll');
    await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(pill).toContainText('Page 3 of 3');

    // Scrolling back to the top shows page 1 ...
    await box.evaluate((el) => el.scrollTo({ top: 0 }));
    await expect(pill).toContainText('Page 1 of 3');

    // ... and scrolling to the end advances the current-page indicator to the last page
    // (drives engagement = max_page/pages → 100 for completion).
    await box.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(pill).toContainText('Page 3 of 3');

    // The single-page toggle collapses the stack to one shared canvas.
    await page.getByRole('button', { name: 'Single page' }).click();
    await expect(page.locator('.pdf-doc--cont')).toHaveCount(0);
    await expect(page.locator('.pdf-doc:not(.pdf-doc--cont) canvas')).toBeVisible();
  });

  for (const [label, width, height, sel, saved] of [
    ['desktop', 1440, 900, '.pdf-pager__pill', 'Page 3 of 3'],
    ['phone', 393, 852, '.pdf-float__label', '3 / 3'],
  ] as const) {
    test(`OP253 reopening a PDF at its saved page never shows page 1 first (${label})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await loginTenant(page);
      // Record every text the page indicator shows, from the moment the lesson page starts.
      await page.addInitScript((s) => {
        const w = window as unknown as { __pill: string[] };
        w.__pill = [];
        new MutationObserver(() => {
          const t = document.querySelector(s)?.textContent?.trim();
          if (t && w.__pill[w.__pill.length - 1] !== t) w.__pill.push(t);
        }).observe(document, { subtree: true, childList: true, characterData: true });
      }, sel);
      await page.goto(lessonUrl(L.pdf)); // completed in the mock: saved page 3
      await expect.poll(() => page.locator('.pdf-scroll').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await page.waitForTimeout(500);
      const seen = await page.evaluate(() => (window as unknown as { __pill: string[] }).__pill);
      expect(seen).toEqual([saved]);
    });
  }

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

test.describe('M4 · Lesson length (LF28)', () => {
  test('LF28 the sidebar and the lesson page show the same real clip length', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.audio)); // a 382 s podcast whose typed estimate is "6 min"
    await expect(page.locator('.ls-submeta')).toContainText('6 min 22 sec');
    const row = page.locator('.linfo', { hasText: 'Principles of Processing (Podcast)' }).first();
    await expect(row.locator('.lmeta')).toContainText('Audio · 6 min 22 sec');
  });
});

test.describe('M4 · Meta lines without a time estimate (LF34)', () => {
  // "Workplace Ethics & Code of Conduct" has no time estimate in the mock.
  const noDot = /(·\s*$)|(·\s*·)/;

  test('LF34 Home, My Courses and the course page show no stray or double dot', async ({ page }) => {
    await loginTenant(page);
    await expectLibraryHome(page);
    const recent = page.locator('.en-meta').filter({ hasText: 'Assigned' }).first(); // LF49: "Not started yet" says Assigned
    await expect(recent).toBeVisible();
    expect(await recent.textContent()).not.toMatch(noDot);

    await page.goto(`${TENANT}/courses`);
    const card = page.locator('.mc-card', { hasText: 'Workplace Ethics' }).locator('.mc-card__meta');
    await expect(card).toContainText('lessons');
    expect(await card.textContent()).not.toMatch(noDot);

    await page.goto(`${TENANT}/courses/enr-onboard`);
    const meta = page.locator('.pane-meta').first();
    await expect(meta).toContainText('lesson');
    expect(await meta.textContent()).not.toMatch(noDot);

    // Due date tile: the date on one line, the days in plain words on their own line.
    const left = page.getByTestId('due-left');
    await expect(left).toHaveText(/^(\d+ days? (left|overdue)|Due today)$/);
    const date = left.locator('xpath=preceding-sibling::span[contains(@class,"ms-val")]');
    const lines = await date.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || '20')));
    expect(lines, 'the due date breaks across lines').toBeLessThanOrEqual(1);
  });
});

test.describe('M4 · Auto-complete at the end (LF29)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('LF29 a text lesson completes by itself at the end of the article, and stays on the lesson', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-12')); // not started; Completion switch on (the default): completes at the end
    const mark = page.locator('.ls-mark-wrap');
    await expect(mark).not.toContainText('Completed');
    await page.locator('app-text-viewer .prose').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(mark).toContainText('Completed', { timeout: 10_000 });
    await expect(page).toHaveURL(/\/lessons\/les-12$/);
    // The sidebar follows: the lesson shows as done.
    await expect(page.locator('.lrow--done', { hasText: 'Exam Preparation Guide' })).toBeVisible();
  });

  test('LF29 a PDF with "auto-complete on last page" completes by itself at the last page', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl('les-11')); // not started; the setting is on for this PDF
    const mark = page.locator('.ls-mark-wrap');
    await expect(page.locator('.pdf-doc--cont')).toHaveCount(3);
    await expect(mark).not.toContainText('Completed');
    await page.locator('.pdf-scroll').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(page.locator('.pdf-pager__pill')).toContainText('Page 3 of 3');
    await expect(mark).toContainText('Completed', { timeout: 10_000 });
    await expect(page).toHaveURL(/\/lessons\/les-11$/);
  });
});

test.describe('M4 · Lesson action bar (LF27)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('LF27 a long Next / Previous title is cut with "…" inside its button and never sits under Mark complete', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.text));
    const next = page.locator('.ls-navcard--next').first();
    const prev = page.locator('.ls-navcard:not(.ls-navcard--next)').first();
    await expect(next).toBeVisible();
    await expect(prev).toBeVisible();
    // Full titles show on hover.
    const nextTitle = (await next.locator('.ls-navcard-title').textContent())!.trim();
    const prevTitle = (await prev.locator('.ls-navcard-title').textContent())!.trim();
    await expect(next).toHaveAttribute('title', `Next: ${nextTitle}`);
    await expect(prev).toHaveAttribute('title', `Previous: ${prevTitle}`);
    // Long titles, as in the SEC40 DEV test ("Video B (watch to the end)…").
    const LONG = 'Video B (watch to the end) with a much longer lesson title than usual';
    await page.locator('.ls-navcard-title').evaluateAll((els, t) => els.forEach((e) => (e.textContent = t)), LONG);

    const rect = (sel: string) => page.locator(sel).first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
    const mark = await rect('.ls-mark-wrap');
    const nextCard = await rect('.ls-navcard--next');
    const prevCard = await rect('.ls-navcard:not(.ls-navcard--next)');
    expect(nextCard.left, 'Next button starts under Mark complete').toBeGreaterThanOrEqual(mark.right);
    expect(prevCard.right, 'Previous button runs under Mark complete').toBeLessThanOrEqual(mark.left);

    for (const card of [next, prev]) {
      const c = await card.evaluate((e) => e.getBoundingClientRect());
      const t = card.locator('.ls-navcard-title');
      const tr = await t.evaluate((e) => e.getBoundingClientRect());
      expect(tr.left, 'title is cut at its start').toBeGreaterThanOrEqual(c.left);
      expect(tr.right, 'title runs past its button').toBeLessThanOrEqual(c.right);
      expect(await t.evaluate((e) => e.scrollWidth > e.clientWidth), 'long title is not shortened with "…"').toBe(true);
    }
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
  test('intro (fresh) → start → select + navigator', async ({ page }) => {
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

    // Navigator opens with a jump grid + legend.
    await page.locator('.q-nav-btn').click();
    await expect(page.getByText('Question navigator')).toBeVisible();
    // The "Mark for review" flag was removed from the quiz UI; only the navigator remains.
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
    // LF21: a retake asks the same questions, so no "fresh questions" promise.
    await expect(page.locator('.submit-note')).toContainText('if you want to try again.');
    await expect(page.locator('.submit-note')).not.toContainText('fresh questions');
    await page.locator('.confirm-ok').click();

    // Result screen (all-first-option scores below the 70% pass mark → failed).
    await expect(page.getByText(/did not pass|You passed/i)).toBeVisible();
    await expect(page.getByText('Question review')).toBeVisible();
    await expect(page.getByRole('button', { name: /Retake quiz/ })).toBeVisible();
  });
});

/**
 * SEC61 / DEC-76 / LF31: lesson files come from signed CDN links that run out. A failed
 * load gets a fresh link from the lesson fetch and carries on from the same spot; a link
 * that keeps failing shows the message, with no download. No right-click menu on files.
 * The mock gives fresh links (`?sig=N`) on every lesson fetch, as the real API does.
 */
test.describe('M4 · Lesson files: quiet link renewal, no download (SEC61, LF31)', () => {
  /** True when a right-click on the element is blocked by the page. */
  const rightClickBlocked = (page: Page, selector: string) =>
    page.locator(selector).first().evaluate((el) => {
      const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    });

  /** One second of silent 8 kHz WAV, so the audio player has something real to load. */
  const silentWav = (): Buffer => {
    const n = 8000;
    const b = Buffer.alloc(44 + n, 128);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8);
    b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(n, 24); b.writeUInt32LE(n, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34);
    b.write('data', 36); b.writeUInt32LE(n, 40);
    return b;
  };

  test('PDF: a link that has run out is renewed and the pages still paint', async ({ page }) => {
    const asked: string[] = [];
    await page.route('**/assets/samples/lesson-sample.pdf*', (route) => {
      asked.push(route.request().url());
      return asked.length === 1 ? route.fulfill({ status: 403, body: 'expired' }) : route.continue();
    });
    await loginTenant(page);
    await page.goto(lessonUrl(L.pdf));
    // The refused link is replaced by a fresh one from a new lesson fetch...
    await expect.poll(() => asked.length, { timeout: 15_000 }).toBeGreaterThan(1);
    expect(new URL(asked[1]).searchParams.get('sig')).not.toBe(new URL(asked[0]).searchParams.get('sig'));
    // ...and the pages on screen really paint from it (a painted canvas gets its CSS size from the
    // render; a blank one has none). OP206: this completed lesson reopens at its saved last page,
    // so the painted page is not always page 1.
    await expect
      .poll(() => page.locator('.pdf-doc--cont canvas').evaluateAll((cs) => cs.some((c) => (c as HTMLCanvasElement).style.width !== '')), { timeout: 15_000 })
      .toBe(true);
    await expect(page.locator('.pdf-error')).toHaveCount(0);
  });

  test('PDF: a link that keeps failing shows the message, and there is no download', async ({ page }) => {
    await page.route('**/assets/samples/lesson-sample.pdf*', (route) => route.fulfill({ status: 403, body: 'denied' }));
    await loginTenant(page);
    await page.goto(lessonUrl(L.pdf));
    await expect(page.locator('.pdf-error')).toContainText('This PDF could not be shown. Please reload the page, or contact your admin.', { timeout: 15_000 });
    await expect(page.getByText('Download PDF')).toHaveCount(0);
    await expect(page.locator('.pdf a[download], .pdf a[href*="lesson-sample.pdf"]')).toHaveCount(0);
  });

  test('PDF: no right-click menu on the pages', async ({ page }) => {
    await loginTenant(page);
    await page.goto(lessonUrl(L.pdf));
    await expect(page.locator('.pdf-scroll')).toBeVisible();
    expect(await rightClickBlocked(page, '.pdf-scroll')).toBe(true);
  });

  test('Audio: a link that has run out is renewed and the player stays usable', async ({ page }) => {
    let calls = 0;
    await page.route('**/assets/samples/*.mp3*', (route) => {
      calls += 1;
      return calls === 1
        ? route.fulfill({ status: 403, body: 'expired' })
        : route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() });
    });
    await loginTenant(page);
    await page.goto(lessonUrl(L.audio));
    await expect.poll(() => page.locator('audio.aud-media').evaluate((a) => (a as HTMLAudioElement).readyState), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(page.locator('.aud-error')).toHaveCount(0);
    await expect(page.locator('.aud-play')).toBeEnabled();
  });

  test('Gallery: an image link that has run out is renewed on the same image; no right-click menu', async ({ page }) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    let mainCalls = 0;
    await page.route('https://picsum.photos/**', (route) => {
      if (route.request().url().includes('/640/480')) {
        mainCalls += 1;
        if (mainCalls === 1) return route.fulfill({ status: 403, body: 'expired' });
      }
      return route.fulfill({ status: 200, contentType: 'image/png', body: png });
    });
    await loginTenant(page);
    await page.goto(lessonUrl(L.gallery));
    const main = page.locator('.gal-figure img');
    await expect.poll(() => main.evaluate((i) => (i as HTMLImageElement).naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(page.locator('.gal-counter')).toContainText('1 / 6');
    expect(await rightClickBlocked(page, '.gal-figure img')).toBe(true);
  });
});

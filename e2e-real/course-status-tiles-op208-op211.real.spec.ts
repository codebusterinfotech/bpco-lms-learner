// e2e-real/course-status-tiles-op208-op211.real.spec.ts
//
// OP208 (batch 8; wording agreed 2026-12-06): on phone a cancelled or expired course shows the same
// reason banner as desktop; the bottom bar keeps "Access ended" and its top line follows the
// "After access ends" setting ("Completed lessons open" / "All lessons open, read-only" /
// "Lessons closed"); an ended course never counts down its due date (desktop: the date with
// "Access ended"; phone: "—" with "Due date"). The admin Enrolments row check (was CS-06) is in the
// admin suite, enrolments-ended-op208 (OP235: learner CI runs only the learner app).
// OP211: an overdue course's phone tile says "1d" with "Overdue", never "-1d DUE IN".
// OP263 (user 2026-12-17): the phone Duration tile shows "—" when the course has no estimated
// duration (it was empty), and the duration itself when it has one.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

type ClosedAccess = 'completed_only' | 'all' | 'none';

test.describe('Ended and overdue course page (OP208, OP211)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published one-lesson course with this setting, assigned to the plain learner due in 10 days. */
  async function enrolled(closedAccess: ClosedAccess = 'completed_only') {
    courseNo += 1;
    const title = `OP208 ${courseNo} ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: 'M' } }));
    const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Read me', content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: '<p>Body.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { closed_access: closedAccess, full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] }, due_date_mode: 'relative', due_date_value: 10 } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    await learner.dispose();
    return { courseId: c['id'], enrolmentId: mine.data!.find((e) => e.course.title === title)!.enrolment_id };
  }

  async function cancelled(closedAccess: ClosedAccess = 'completed_only') {
    const e = await enrolled(closedAccess);
    await ok(await admin.post(`/api/v1/admin/enrolments/${e.enrolmentId}/cancel`, { data: { reason: 'OP208 check' } }));
    return e;
  }

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    const plain = await apiClient();
    await ok(await plain.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await plain.get('/api/v1/me'));
    plainId = (me.user?.id ?? me.id)!;
    await plain.dispose();
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  const openAs = async (page: Page, width: number, enrolmentId: string, opts: { expired?: boolean } = {}) => {
    await page.setViewportSize({ width, height: 844 });
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    if (opts.expired) {
      // "Expired" comes only from the nightly job a day after completion. The page reads only the
      // enrolment status for it, so the real cancelled enrolment is shown with status "expired".
      await page.route(`**/api/v1/learner/courses/${enrolmentId}`, async (route) => {
        const res = await route.fetch();
        const body = await res.json();
        body.enrolment.status = 'expired';
        await route.fulfill({ response: res, json: body });
      });
    }
    await page.goto(`${origin()}/courses/${enrolmentId}`);
  };
  const phoneBanner = (page: Page) => page.locator('.cs-mobile .status-banner--ended');

  test('CS-01 phone, cancelled: the reason banner shows', async ({ page }) => {
    const { enrolmentId } = await cancelled();
    await openAs(page, 390, enrolmentId);
    await expect(phoneBanner(page)).toBeVisible();
    await expect(phoneBanner(page)).toContainText('Your access to this course has been cancelled. Completed lessons stay available to review, but progress is now read-only.');
  });

  test('CS-02 phone, expired: the reason banner says it has expired', async ({ page }) => {
    const { enrolmentId } = await cancelled();
    await openAs(page, 390, enrolmentId, { expired: true });
    await expect(phoneBanner(page)).toBeVisible();
    await expect(phoneBanner(page)).toContainText('Your access to this course has expired.');
  });

  for (const [setting, line] of [
    ['completed_only', 'Completed lessons open'],
    ['all', 'All lessons open, read-only'],
    ['none', 'Lessons closed'],
  ] as const) {
    test(`CS-03 phone bar: "Access ended" with "${line}" for the "${setting}" setting`, async ({ page }) => {
      const { enrolmentId } = await cancelled(setting);
      await openAs(page, 390, enrolmentId);
      const bar = page.locator('.m-resume--ended');
      await expect(bar.locator('.m-resume-eyebrow')).toHaveText(line);
      await expect(bar.locator('.m-resume-title')).toHaveText('Access ended');
      await expect(bar).not.toContainText('Read-only');
    });
  }

  test('CS-04 an ended course shows no due countdown: desktop date + "Access ended", phone "—" with "Due date"', async ({ page }) => {
    const { enrolmentId } = await cancelled();
    await openAs(page, 1280, enrolmentId);
    await expect(page.locator('.cs-desktop [data-testid="due-left"]')).toHaveText('Access ended');
    await expect(page.locator('.cs-desktop .ms-item', { hasText: 'Due date' })).not.toContainText('left');
    await page.setViewportSize({ width: 390, height: 844 });
    const tile = page.locator('.cs-mobile .m-tilebox--due');
    await expect(tile.locator('.mt-val')).toHaveText('—');
    await expect(tile.locator('.mt-label')).toHaveText('Due date');
  });

  test('CS-05 phone, overdue: the tile says "1d" with "Overdue", no minus sign', async ({ page }) => {
    const { enrolmentId } = await enrolled();
    await ok(await admin.patch(`/api/v1/admin/enrolments/${enrolmentId}/due-date`, { data: { due_date_mode: 'absolute', due_date_value: new Date(Date.now() - 30 * 3600_000).toISOString() } }));
    await openAs(page, 390, enrolmentId);
    const tile = page.locator('.cs-mobile .m-tilebox--due');
    await expect(tile.locator('.mt-val')).toHaveText('1d');
    await expect(tile.locator('.mt-label')).toHaveText('Overdue');
    await expect(tile).toHaveClass(/m-tilebox--overdue/);
  });

  test('CS-06 phone, no estimated duration: the Duration tile shows "—"', async ({ page }) => {
    const { enrolmentId } = await enrolled();
    await openAs(page, 390, enrolmentId);
    const tile = page.locator('.cs-mobile .m-tilebox', { has: page.locator('.mt-label', { hasText: 'Duration' }) });
    await expect(tile.locator('.mt-val')).toHaveText('—');
  });

  test('CS-07 phone, with an estimated duration: the Duration tile shows it', async ({ page }) => {
    const { courseId, enrolmentId } = await enrolled();
    await ok(await admin.patch(`/api/v1/admin/courses/${courseId}`, { data: { estimated_duration_minutes: 15 } }));
    await openAs(page, 390, enrolmentId);
    const tile = page.locator('.cs-mobile .m-tilebox', { has: page.locator('.mt-label', { hasText: 'Duration' }) });
    await expect(tile.locator('.mt-val')).toHaveText('15 min');
  });
});

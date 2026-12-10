// e2e-real/learner-items-batch.real.spec.ts: learner screen items batch (user 2026-12-10).
// - OP225: a completed course keeps its due date and says how it went: desktop "Completed on time" /
//   "Completed late" under the date; phone tile "On time" / "Late" with "Due <date>". No countdown.
// - OP246: the locked Mark complete shows a lock icon, not a part-filled ring (it looked like a spinner).
// - OP248: phone Home's "My progress" shows "N courses completed" with the desktop Completed tile's count.
// Each test saves its screenshots first (SHOTS=<folder>, SHOT_TAG=before|after), then checks.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

const SHOTS = process.env['SHOTS'];
const TAG = process.env['SHOT_TAG'] ?? 'run';
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${TAG}-${name}.png`, fullPage: false });
};

test.describe('Learner screen items batch (OP225, OP246, OP248)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published course with these text lessons, assigned to the plain learner due in 10 days. */
  async function enrolled(lessonHtml: string[]) {
    courseNo += 1;
    const title = `Batch L ${courseNo} ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: 'M' } }));
    const lessonIds: string[] = [];
    for (const [i, html] of lessonHtml.entries()) {
      const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: `Read ${i + 1}`, content_type: 'text' } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: html } }));
      lessonIds.push(les['id']);
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] }, due_date_mode: 'relative', due_date_value: 10 } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    const enrolmentId = mine.data!.find((e) => e.course.title === title)!.enrolment_id;
    return { enrolmentId, lessonIds, learner };
  }

  /** The plain learner finishes every lesson (the course completes). */
  async function completed() {
    const e = await enrolled(['<p>Short.</p>']);
    for (const id of e.lessonIds) {
      await ok(await e.learner.patch(`/api/v1/learner/courses/${e.enrolmentId}/lessons/${id}/position`, { data: { scrolled_to_bottom: true } }));
      await ok(await e.learner.post(`/api/v1/learner/courses/${e.enrolmentId}/lessons/${id}/complete`));
    }
    await e.learner.dispose();
    return e.enrolmentId;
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

  const signedIn = async (page: Page, width: number) => {
    await page.setViewportSize({ width, height: width < 800 ? 852 : 900 });
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
  };
  /** Shows the completion as later than the due date (a real late completion needs a due date in the past). */
  const asLate = (page: Page, enrolmentId: string) =>
    page.route(`**/api/v1/learner/courses/${enrolmentId}`, async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      if (body.enrolment?.due_date) body.enrolment.completed_at = new Date(new Date(body.enrolment.due_date).getTime() + 86_400_000).toISOString();
      await route.fulfill({ response: res, json: body });
    });

  /** Desktop then phone course page: screenshots first, then the texts to check. */
  async function coursePage(page: Page, enrolmentId: string, name: string) {
    await signedIn(page, 1440);
    await page.goto(`${origin()}/courses/${enrolmentId}`);
    await expect(page.getByTestId('due-left')).toBeVisible();
    await shot(page, `op225-desktop-${name}`);
    const desktop = (await page.getByTestId('due-left').textContent())!.trim();
    await signedIn(page, 393);
    await page.goto(`${origin()}/courses/${enrolmentId}`);
    const tile = page.locator('.m-tilebox--due');
    await expect(tile).toBeVisible();
    await shot(page, `op225-phone-${name}`);
    return { desktop, value: (await tile.locator('.mt-val').textContent())!.trim(), label: (await tile.locator('.mt-label').textContent())!.trim() };
  }

  test('OP225 completed on time: desktop "Completed on time" under the date, phone "On time" with "Due <date>"', async ({ page }) => {
    const t = await coursePage(page, await completed(), 'on-time');
    expect(t.desktop).toBe('Completed on time');
    expect(t.value).toBe('On time');
    expect(t.label).toMatch(/^Due \d{1,2} [A-Z][a-z]{2}$/i);
  });

  test('OP225 completed late: desktop "Completed late", phone "Late"', async ({ page }) => {
    const enrolmentId = await completed();
    await asLate(page, enrolmentId);
    const t = await coursePage(page, enrolmentId, 'late');
    expect(t.desktop).toBe('Completed late');
    expect(t.value).toBe('Late');
  });

  test('OP246 a locked lesson shows a lock on Mark complete, no ring (phone and desktop)', async ({ page }) => {
    const long = Array.from({ length: 60 }, (_, i) => `<p>Paragraph ${i + 1} of a long article that needs scrolling to the end.</p>`).join('');
    const e = await enrolled([long]);
    await e.learner.dispose();
    const seen: { lock: number; ring: number; disabled: boolean }[] = [];
    for (const [width, name] of [[393, 'phone'], [1440, 'desktop']] as const) {
      await signedIn(page, width);
      await page.goto(`${origin()}/courses/${e.enrolmentId}/lessons/${e.lessonIds[0]}`);
      const button = page.locator('app-mark-complete-button button:visible').first();
      await expect(button).toBeVisible();
      await button.scrollIntoViewIfNeeded();
      await shot(page, `op246-${name}-locked`);
      if (name === 'phone') {
        // Part way through, where the old part-filled ring looked like a loading spinner.
        await page.mouse.move(196, 400);
        for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 250);
        await page.waitForTimeout(800);
        await shot(page, 'op246-phone-part-way');
      }
      seen.push({ lock: await button.locator('[data-testid="mc-lock"]').count(), ring: await button.locator('.ring-fg').count(), disabled: await button.isDisabled() });
    }
    for (const s of seen) expect(s).toEqual({ lock: 1, ring: 0, disabled: true });
  });

  test('OP248 phone Home shows "N courses completed" with the desktop Completed tile\'s count', async ({ page }) => {
    await completed(); // at least one completion
    await signedIn(page, 1440);
    await page.goto(`${origin()}/`);
    const tileNum = page.locator('[data-testid="my-progress"] .sum-cell', { hasText: 'Completed' }).locator('.sum-cell__num');
    await expect(tileNum).toHaveText(/^\d+$/);
    const n = Number(await tileNum.textContent());

    await signedIn(page, 393);
    await page.goto(`${origin()}/`);
    await expect(page.getByTestId('my-progress')).toBeVisible();
    await page.getByTestId('my-progress').scrollIntoViewIfNeeded();
    await shot(page, 'op248-phone-home');
    await expect(page.getByTestId('phone-completed')).toHaveText(`${n} ${n === 1 ? 'course' : 'courses'} completed`);
  });
});

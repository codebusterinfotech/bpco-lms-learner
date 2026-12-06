// e2e-real/drip-lock-texts-op207.real.spec.ts
//
// OP207 (DEC-218 Q10): the desktop module cards and Up next (desktop Overview and the phone info
// sheet) say the real lock reason: a date lock shows the date, an order lock says "Complete the
// earlier lessons to unlock" (wording agreed 2026-12-06). OP171: the lock page Prerequisites card
// lists the required lessons that really block, across modules, and never optional ones.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

const ORDER = 'Complete the earlier lessons to unlock';
const LONG = '<p>Practice paragraph. Read it to the end to complete the lesson.</p>'.repeat(150);

test.describe('Lock texts and prerequisites (OP207, OP171)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  const ids: Record<string, string> = {};

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published course with these modules and lessons, assigned to the plain learner. */
  async function course(drip: Record<string, string>, modules: { title: string; days?: number; lessons: { key: string; title: string; optional?: boolean }[] }[]) {
    const title = `OP207 ${drip['drip_mode']} ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    for (const m of modules) {
      const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: m.title } }));
      if (m.days !== undefined) await ok(await admin.patch(`/api/v1/admin/modules/${mod['id']}`, { data: { unlock_offset_days: m.days } }));
      for (const l of m.lessons) {
        const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: l.title, content_type: 'text' } }));
        await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: LONG } }));
        if (l.optional) await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}`, { data: { is_required: false } }));
        ids[l.key] = les['id'];
      }
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { ...drip, full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] } } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    await learner.dispose();
    return mine.data!.find((e) => e.course.title === title)!.enrolment_id;
  }

  let scheduled = '';
  let sequential = '';

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    const plain = await apiClient();
    await ok(await plain.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await plain.get('/api/v1/me'));
    plainId = (me.user?.id ?? me.id)!;
    await plain.dispose();

    scheduled = await course({ drip_mode: 'scheduled', schedule_granularity: 'module', schedule_date_mode: 'relative_enrolment' }, [
      { title: 'Getting started', lessons: [{ key: 's1', title: 'Welcome' }, { key: 's2', title: 'How this course works' }] },
      { title: 'Week two', days: 7, lessons: [{ key: 's3', title: 'Safety basics' }] },
    ]);
    sequential = await course({ drip_mode: 'sequential_module' }, [
      { title: 'Basics', lessons: [{ key: 'intro', title: 'Intro' }, { key: 'extra', title: 'Extra reading', optional: true }, { key: 'key', title: 'Key rules' }] },
      { title: 'Practice', lessons: [{ key: 'case1', title: 'Case one' }, { key: 'case2', title: 'Case two' }] },
    ]);
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  const signIn = async (page: Page) =>
    ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
  /**
   * "Unlocks 13 Dec" / "Unlocks 13 Dec 2026", as the page formats it in the browser's zone.
   * OP237: called before page.goto. A call made while the app starts could carry the session that the
   * app's start-up refresh is replacing (401 "Your session is no longer valid", seen in CI; as OP233).
   */
  const dateText = async (page: Page, enrolmentId: string, lessonKey: string, withYear: boolean) => {
    const detail = await ok<{ modules: { lessons: { id: string; unlock_at: string | null }[] }[] }>(await page.request.get(`${origin()}/api/v1/learner/courses/${enrolmentId}`));
    const at = detail.modules.flatMap((m) => m.lessons).find((l) => l.id === ids[lessonKey])!.unlock_at!;
    return page.evaluate(([iso, year]) => `Unlocks ${new Intl.DateTimeFormat('en-GB', year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }).format(new Date(iso))}`, [at, withYear] as const);
  };

  test('OP207-01 desktop module cards: a date lock shows the date, an order lock says to complete the earlier lessons', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn(page);
    const unlocks = await dateText(page, scheduled, 's3', false);
    await page.goto(`${origin()}/courses/${scheduled}`);
    const week2 = page.locator('.ov-card', { hasText: 'Week two' });
    await expect(week2.locator('.ov-locked')).toHaveText(unlocks);
    await expect(page.getByText(/Unlocks after Module/)).toHaveCount(0);

    await page.goto(`${origin()}/courses/${sequential}`);
    await expect(page.locator('.ov-card', { hasText: 'Practice' }).locator('.ov-locked')).toHaveText(ORDER);
  });

  test('OP207-02 desktop Up next: date lock shows the date, order lock says to complete the earlier lessons', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn(page);
    const unlocks = await dateText(page, scheduled, 's3', true);
    await page.goto(`${origin()}/courses/${scheduled}/lessons/${ids['s2']}`);
    await expect(page.locator('.ls-up--locked')).toContainText(unlocks);
    await page.goto(`${origin()}/courses/${sequential}/lessons/${ids['key']}`);
    await expect(page.locator('.ls-up--locked')).toContainText(ORDER);
    await expect(page.getByText('Unlocks after you complete this lesson')).toHaveCount(0);
  });

  test('OP207-03 phone info sheet Up next says the same', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const unlocks = await dateText(page, scheduled, 's3', true);
    await page.goto(`${origin()}/courses/${scheduled}/lessons/${ids['s2']}`);
    await page.getByRole('button', { name: 'Lesson info' }).click();
    const sheet = page.getByRole('dialog', { name: 'Lesson details' });
    await expect(sheet.locator('.ls-up--locked')).toContainText(unlocks);
    await page.goto(`${origin()}/courses/${sequential}/lessons/${ids['key']}`);
    await page.getByRole('button', { name: 'Lesson info' }).click();
    await expect(page.getByRole('dialog', { name: 'Lesson details' }).locator('.ls-up--locked')).toContainText(ORDER);
    await expect(page.getByText('Unlocks after this lesson')).toHaveCount(0);
  });

  for (const [device, width] of [['desktop', 1280], ['phone', 390]] as const) {
    test(`OP171-01 lock page lists the lesson that really blocks, from the earlier module, never optional ones (${device})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await signIn(page);
      await page.goto(`${origin()}/courses/${sequential}/lessons/${ids['case2']}`);
      const card = page.locator('.prereq-card');
      // Nothing done yet: both required lessons of Module 1 block; the optional one is not listed.
      await expect(card).toContainText('0 of 2 done');
      await expect(card.locator('.prereq-title')).toHaveText(['Intro', 'Key rules']);
      await page.getByRole('link', { name: 'Go to next prerequisite ›' }).click();
      await expect(page).toHaveURL(new RegExp(`/lessons/${ids['intro']}$`));
    });
  }
});

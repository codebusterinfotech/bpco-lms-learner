// e2e-real/completion-page-op202.real.spec.ts
//
// OP202 (DEC-218 Q10 item 5; wording agreed 2026-12-06): the completion page counts required
// lessons and says so ("Required lessons completed" on desktop, "Required lessons complete" on the
// phone tile); a same-day completion shows minutes or hours, never "1d" / "1 day"; on phone the
// third decorative star sits in the hero card beside the trophy and never on a tile.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Completion page counts and time (OP202)', () => {
  let admin: APIRequestContext;
  let enrolmentId = '';

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await learner.get('/api/v1/me'));
    const plainId = (me.user?.id ?? me.id)!;

    // One optional and one required lesson, both "As soon as the learner opens it": opening both
    // completes the course with 2 lessons done, 1 of them required.
    const title = `OP202 ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: 'M' } }));
    const ids: string[] = [];
    for (const [name, optional] of [['Bonus tip', true], ['Quick read', false]] as const) {
      const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: name, content_type: 'text' } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: `<p>${name}.</p>` } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}`, { data: { complete_on_open: true, ...(optional ? { is_required: false } : {}) } }));
      ids.push(les['id']);
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] } } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    enrolmentId = mine.data!.find((e) => e.course.title === title)!.enrolment_id;
    for (const id of ids) await ok(await learner.get(`/api/v1/learner/courses/${enrolmentId}/lessons/${id}`));
    await learner.dispose();
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  const open = async (page: Page, width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    await page.goto(`${origin()}/courses/${enrolmentId}/complete`);
  };
  // The test finishes the course seconds before the page opens: "Under 1 min" (or "1 min" on a slow run).
  const SAME_DAY = /^(Under 1 min|1 min)$/;

  test('CP-01 desktop: "Required lessons completed" counts the required lesson; the time is in minutes', async ({ page }) => {
    await open(page, 1280);
    const lessons = page.locator('.c-stat', { has: page.locator('.c-stat-ico--lessons') });
    await expect(lessons.locator('.c-stat-label')).toHaveText('Required lessons completed');
    await expect(lessons.locator('.c-stat-val')).toHaveText('1');
    const time = page.locator('.c-stat', { has: page.locator('.c-stat-ico--time') });
    await expect(time.locator('.c-stat-val')).toHaveText(SAME_DAY);
  });

  test('CP-02 phone: "Required lessons complete" tile, the time in minutes, and no star on a tile', async ({ page }) => {
    await open(page, 390);
    const tile = (label: string) => page.locator('.cm-tile', { has: page.locator('.ct-label', { hasText: label }) });
    await expect(tile('Required lessons complete').locator('.ct-val')).toHaveText('1 of 1');
    await expect(tile('Duration').locator('.ct-val')).toHaveText(SAME_DAY);

    const star = page.locator('.cm-scroll .star--3');
    await expect(star).toBeVisible();
    const s = (await star.boundingBox())!;
    const hero = (await page.locator('.cm-hero').boundingBox())!;
    expect(s.y >= hero.y && s.y + s.height <= hero.y + hero.height).toBe(true);
    for (const t of await page.locator('.cm-tile').all()) {
      const b = (await t.boundingBox())!;
      const overlaps = s.x < b.x + b.width && s.x + s.width > b.x && s.y < b.y + b.height && s.y + s.height > b.y;
      expect(overlaps).toBe(false);
    }
  });
});

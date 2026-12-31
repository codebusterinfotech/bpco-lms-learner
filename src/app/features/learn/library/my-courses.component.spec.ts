// Component test for My Courses (LearnerApiClient mocked).
// LF32 (DEC-81): a course without a category comes from the API as `category: null`;
// the page must still show every card, with no category label on that one.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LearnerApiClient } from '../data/learner-api.client';
import type { MyCoursesItem } from '../models/learner.models';
import { MyCoursesComponent } from './my-courses.component';

/** `category` as the API sends it: an object, or null for a course without one. */
function item(id: string, title: string, category: { id: string; name: string } | null): MyCoursesItem {
  return {
    enrolment_id: `enr-${id}`,
    course: {
      id: `course-${id}`,
      title,
      slug: id,
      lesson_count: 4,
      short_description: '',
      cover_image_url: null,
      duration_estimate_minutes: 10,
      category,
    },
    status: 'active',
    progress_percent: 25,
    lessons_completed_count: 1,
    total_required_lessons: 4,
    due_date: null,
    is_overdue: false,
    enrolled_at: '2026-11-01T00:00:00.000Z',
    started_at: null,
    completed_at: null,
  } as MyCoursesItem;
}

describe('MyCoursesComponent', () => {
  async function render(data: MyCoursesItem[]) {
    const getMyCourses = vi.fn(async () => ({ data, pagination: { page: 1, total_pages: 1, total: data.length } }));
    await TestBed.configureTestingModule({
      imports: [MyCoursesComponent],
      providers: [provideRouter([]), { provide: LearnerApiClient, useValue: { getMyCourses } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyCoursesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('LF32: a course with no category still shows its card, without a category label', async () => {
    const el = await render([
      item('a', 'Fire safety', { id: 'cat-1', name: 'Compliance' }),
      item('b', 'SEC batch check', null),
    ]);

    const titles = [...el.querySelectorAll('.mc-card__title')].map((t) => t.textContent?.trim());
    expect(titles).toEqual(['Fire safety', 'SEC batch check']);

    const cards = [...el.querySelectorAll('.mc-card')];
    expect(cards[0].querySelector('.mc-card__cat')?.textContent?.trim()).toBe('Compliance');
    expect(cards[1].querySelector('.mc-card__cat')).toBeNull();
  });

  it('LF81: the card counts lessons in the shared wording ("1 of 1 lesson", "required" with optional ones)', async () => {
    const counts = (i: MyCoursesItem, done: number, required: number, all: number): MyCoursesItem =>
      ({ ...i, lessons_completed_count: done, total_required_lessons: required, course: { ...i.course, lesson_count: all } }) as MyCoursesItem;
    const el = await render([
      counts(item('a', 'One lesson', null), 1, 1, 1),
      counts(item('b', 'Three lessons', null), 1, 3, 3),
      counts(item('c', 'With an optional one', null), 1, 3, 4),
    ]);

    const meta = [...el.querySelectorAll('.mc-card__meta')].map((m) => m.textContent?.trim());
    expect(meta[0]).toContain('1 of 1 lesson');
    expect(meta[0]).not.toContain('lessons');
    expect(meta[1]).toContain('1 of 3 lessons');
    expect(meta[2]).toContain('1 of 3 required lessons');
  });

  it('SW69-4 "In progress" asks only for started courses; the other filters do not', async () => {
    const getMyCourses = vi.fn<(q?: unknown) => Promise<unknown>>(async () => ({ data: [], pagination: { page: 1, total_pages: 1, total: 0 } }));
    await TestBed.configureTestingModule({
      imports: [MyCoursesComponent],
      providers: [provideRouter([]), { provide: LearnerApiClient, useValue: { getMyCourses } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyCoursesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const press = async (label: string) => {
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click();
      await fixture.whenStable();
      return getMyCourses.mock.calls.at(-1)![0];
    };
    expect(await press('In progress')).toMatchObject({ status: ['active'], started: true });
    expect(((await press('Overdue')) as { started?: boolean }).started).toBeUndefined();
    expect(((await press('All')) as { started?: boolean }).started).toBeUndefined();
  });
});

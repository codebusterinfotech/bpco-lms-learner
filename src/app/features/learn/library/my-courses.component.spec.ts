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
});

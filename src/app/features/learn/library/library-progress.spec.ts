// SW69: Home, "My progress" ring and the "all done" line.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { LearnerApiClient } from '../data/learner-api.client';
import { LibraryComponent } from './library.component';

describe('Home: My progress (SW69)', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function home(statuses: string[], progress: { lessons_done: number; lessons_total: number; active_courses: number }) {
    const course = (i: number) => ({ id: `c${i}`, title: `Course ${i}`, slug: `c${i}`, cover_image_url: null, lesson_count: 2, category: null });
    const row = (status: string, i: number) => ({
      enrolment_id: `e${i}`, course: course(i), status, progress_percent: status === 'completed' ? 100 : 50,
      lessons_completed_count: 1, total_required_lessons: 2, due_date: null, is_overdue: false,
      enrolled_at: null, started_at: null, completed_at: status === 'completed' ? '2026-12-30T00:00:00Z' : null, last_accessed_at: null,
    });
    const rows = statuses.map(row);
    const api = {
      getNav: async () => ({ show_certificates: false }),
      getHome: async () => ({ continue_learning: [], due_soon: [], recently_enrolled: [], completed: rows.filter((r) => r.status === 'completed'), completed_total: rows.length, progress, time_spent_seconds: 0 }),
      getMyCourses: async () => ({ data: rows, pagination: { page: 1, total_pages: 1, total: rows.length } }),
    };
    TestBed.configureTestingModule({ imports: [LibraryComponent], providers: [provideRouter([]), MessageService, { provide: LearnerApiClient, useValue: api }] });
    const f = TestBed.createComponent(LibraryComponent);
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r, 20));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return { ring: el.querySelector('[data-testid="my-progress"] .prog-ring b')?.textContent?.trim(), done: el.querySelector('[data-testid="all-done"]')?.textContent ?? '' };
  }

  it('SW69-12 one finished course: 100%, and the text does not say "all 1"', async () => {
    const h = await home(['completed'], { lessons_done: 0, lessons_total: 0, active_courses: 0 });
    expect(h.ring).toBe('100%');
    expect(h.done).toContain('You have finished your course and spent');
    expect(h.done).not.toContain('all 1');
  });

  it('SW69-13 two finished courses: 100%, "all 2 of your courses"', async () => {
    const h = await home(['completed', 'completed'], { lessons_done: 0, lessons_total: 0, active_courses: 0 });
    expect(h.ring).toBe('100%');
    expect(h.done).toContain('You have finished all 2 of your courses and spent');
  });

  it('SW69-14 one of two finished: the value stays as before', async () => {
    const h = await home(['completed', 'active'], { lessons_done: 1, lessons_total: 4, active_courses: 1 });
    expect(h.ring).toBe('25%');
  });
});

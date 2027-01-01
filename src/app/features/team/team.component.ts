// src/app/features/team/team.component.ts
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamCourse, TeamMember, TeamMemberCourse, TeamPost, TeamResponse, TeamState } from '../learn/models/team.models';
import { SkeletonComponent } from '../learn/shared/components/skeleton.component';

/**
 * SW52 "My Team", called "Karyakar" since SW70 (/team): the people below the signed-in person, by place and designation, with how
 * many of their courses are done. The API works out who is below; this page only shows it.
 * SW58: the "Courses" view shows which courses they have; one course opens the people who have it, each
 * with the progress. The address keeps the view (?view=courses&course=<id>), so Back works on a phone.
 * The menu has the page only when there is somebody (show_team of /learner/nav).
 */
@Component({
  selector: 'app-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NgTemplateOutlet, SkeletonComponent],
  templateUrl: './team.component.html',
  styleUrl: './team.component.scss',
})
export class TeamComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly view = signal<'people' | 'courses'>('people');
  /** The course whose people are shown; null = not one course. */
  protected readonly courseId = signal<string | null>(null);
  protected readonly state = signal<TeamState | null>(null);
  /** null = not loaded yet. */
  protected readonly courses = signal<TeamCourse[] | null>(null);
  protected readonly coursesFailed = signal(false);
  protected readonly course = computed(() => this.courses()?.find((c) => c.id === this.courseId()) ?? null);
  protected readonly states = computed<{ key: TeamState | null; label: string; count: number }[]>(() => {
    const c = this.course();
    if (!c) return [];
    const all: { key: TeamState | null; label: string; count: number }[] = [
      { key: null, label: 'All', count: c.people },
      { key: 'completed', label: 'Completed', count: c.completed },
      { key: 'in_progress', label: 'In progress', count: c.inProgress },
      { key: 'not_started', label: 'Not opened', count: c.notStarted },
      { key: 'late', label: 'Overdue', count: c.late },
    ];
    return all.filter((s) => s.key === null || s.count);
  });
  /** The opened people of the "People" view, with their courses. */
  protected readonly opened = signal<Record<string, TeamMemberCourse[] | 'loading' | 'failed'>>({});

  protected readonly numberLabel = environment.profileNumberLabel ?? 'Employee ID';
  protected readonly search = signal('');
  /** null = every designation. */
  protected readonly designationId = signal<number | null>(null);
  /** The newest answer: my designations, the filter and the counts. */
  protected readonly team = signal<TeamResponse | null>(null);
  protected readonly items = signal<TeamMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal(false);
  protected readonly moreFailed = signal(false);
  protected readonly hasMore = computed(() => this.items().length < (this.team()?.totalItems ?? 0));

  private page = 1;
  /** Answers of an older search or filter are dropped. */
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const course = q.get('course');
      this.view.set(course || q.get('view') === 'courses' ? 'courses' : 'people');
      this.courseId.set(course);
      this.search.set('');
      this.designationId.set(null);
      this.state.set(null);
      this.items.set([]);
      if (this.view() === 'courses') void this.loadCourses();
      void this.reload();
    });
  }

  protected go(view: 'people' | 'courses', course: string | null = null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: view === 'people' ? {} : { view, ...(course ? { course } : {}) } });
  }

  protected async loadCourses(): Promise<void> {
    this.coursesFailed.set(false);
    try {
      this.courses.set((await this.api.getTeamCourses()).items);
    } catch {
      this.coursesFailed.set(true);
    }
  }

  protected async toggle(m: TeamMember): Promise<void> {
    const set = (v: TeamMemberCourse[] | 'loading' | 'failed') => this.opened.update((o) => ({ ...o, [m.id]: v }));
    const now = this.opened()[m.id];
    if (now && now !== 'failed') {
      this.opened.update((o) => Object.fromEntries(Object.entries(o).filter(([id]) => id !== m.id)));
      return;
    }
    set('loading');
    try {
      const { items } = await this.api.getTeamMemberCourses(m.id);
      if (this.opened()[m.id]) set(items);
    } catch {
      if (this.opened()[m.id]) set('failed');
    }
  }

  protected async reload(): Promise<void> {
    clearTimeout(this.timer);
    const mine = ++this.asked;
    this.loading.set(true);
    this.loadingMore.set(false);
    this.error.set(false);
    this.moreFailed.set(false);
    this.opened.set({});
    try {
      const res = await this.api.getTeam(this.query(1));
      if (mine !== this.asked) return;
      this.page = 1;
      this.team.set(res);
      this.items.set(res.items);
    } catch {
      if (mine === this.asked) this.error.set(true);
    } finally {
      if (mine === this.asked) this.loading.set(false);
    }
  }

  protected async loadMore(): Promise<void> {
    if (this.loadingMore()) return;
    const mine = this.asked;
    this.loadingMore.set(true);
    this.moreFailed.set(false);
    try {
      const res = await this.api.getTeam(this.query(this.page + 1));
      if (mine !== this.asked) return;
      this.page += 1;
      this.items.update((now) => [...now, ...res.items.filter((n) => !now.some((o) => o.id === n.id))]);
    } catch {
      if (mine === this.asked) this.moreFailed.set(true);
    } finally {
      if (mine === this.asked) this.loadingMore.set(false);
    }
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.reload(), 350);
  }

  protected pick(id: number | null): void {
    if (this.designationId() === id) return;
    this.designationId.set(id);
    void this.reload();
  }

  protected pickState(s: TeamState | null): void {
    if (this.state() === s) return;
    this.state.set(s);
    void this.reload();
  }

  protected reset(): void {
    this.search.set('');
    this.designationId.set(null);
    this.state.set(null);
    void this.reload();
  }

  /** "Rajkot-1 (Zone)", with the place it is in when many share a name. */
  protected placeText(p: TeamPost): string {
    return `${p.place.name} (${p.place.kind})`;
  }

  /** SW70: the first letters of the first and the last word of the name, for the round badge. */
  protected initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    return [words[0], words.length > 1 ? words[words.length - 1] : ''].map((w) => Array.from(w ?? '')[0] ?? '').join('').toUpperCase() || '?';
  }

  /** A part of the people of a course, for the coloured bar. */
  protected share(count: number, c: TeamCourse): number {
    return c.people ? (count / c.people) * 100 : 0;
  }

  protected donePercent(m: TeamMember): number {
    return m.courses.assigned ? Math.round((m.courses.completed / m.courses.assigned) * 100) : 0;
  }

  private query(page: number) {
    return {
      q: this.search().trim() || undefined, designationId: this.designationId() ?? undefined,
      courseId: this.courseId() ?? undefined, state: this.state() ?? undefined, page,
    };
  }
}

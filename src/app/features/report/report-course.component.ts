// src/app/features/report/report-course.component.ts
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamCourse, TeamMember, TeamPost, TeamProgress, TeamResponse, TeamState } from '../learn/models/team.models';
import { SkeletonComponent } from '../learn/shared/components/skeleton.component';

/**
 * SW72 (/report/course/:courseId): one course of the Report page. The title and the numbers of the
 * course on top, and below them the karyakar who have it, each with the progress.
 */
@Component({
  selector: 'app-report-course',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, SkeletonComponent],
  templateUrl: './report-course.component.html',
  styleUrls: ['./report.component.scss', './report-course.component.scss'],
})
export class ReportCourseComponent {
  private readonly api = inject(LearnerApiClient);

  protected readonly numberLabel = environment.profileNumberLabel ?? 'Employee ID';
  private readonly courseId = signal('');
  /** undefined = not loaded yet, null = not a course of the people below. */
  protected readonly course = signal<TeamCourse | null | undefined>(undefined);
  protected readonly tiles = computed<{ key: TeamState | null; label: string; count: number }[]>(() => {
    const c = this.course();
    return !c ? [] : [
      { key: null, label: 'People', count: c.people },
      { key: 'completed', label: 'Completed', count: c.completed },
      { key: 'in_progress', label: 'In progress', count: c.inProgress },
      { key: 'not_started', label: 'Not opened', count: c.notStarted },
      { key: 'late', label: 'Overdue', count: c.late },
    ];
  });

  protected readonly search = signal('');
  /** null = every designation. */
  protected readonly designationId = signal<number | null>(null);
  /** null = everybody who has the course. */
  protected readonly state = signal<TeamState | null>(null);
  protected readonly team = signal<TeamResponse | null>(null);
  protected readonly items = signal<TeamMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly moreFailed = signal(false);
  protected readonly hasMore = computed(() => this.items().length < (this.team()?.totalItems ?? 0));

  private page = 1;
  /** Answers of an older course, search or filter are dropped. */
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      this.courseId.set(p.get('courseId') ?? '');
      this.course.set(undefined);
      this.team.set(null);
      this.reset();
    });
  }

  /** The course itself is asked once; a new search or filter asks only the people. */
  protected async reload(): Promise<void> {
    clearTimeout(this.timer);
    const mine = ++this.asked;
    this.loading.set(true);
    this.loadingMore.set(false);
    this.error.set(false);
    this.moreFailed.set(false);
    try {
      if (!this.course()) {
        const { items } = await this.api.getTeamCourses();
        if (mine !== this.asked) return;
        this.course.set(items.find((c) => c.id === this.courseId()) ?? null);
      }
      if (!this.course()?.people) return;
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

  protected placeText(p: TeamPost): string {
    return `${p.place.name} (${p.place.kind})`;
  }

  protected stateText(p: TeamProgress): string {
    return { completed: 'Completed', in_progress: 'In progress', not_started: 'Not opened', ended: 'Access ended' }[p.state];
  }

  private query(page: number) {
    return {
      courseId: this.courseId(), q: this.search().trim() || undefined,
      designationId: this.designationId() ?? undefined, state: this.state() ?? undefined, page,
    };
  }
}

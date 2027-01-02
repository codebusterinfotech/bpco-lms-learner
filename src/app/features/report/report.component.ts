// src/app/features/report/report.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamCourse, TeamMember, TeamMemberCourse, TeamPost, TeamResponse } from '../learn/models/team.models';
import { SkeletonComponent } from '../learn/shared/components/skeleton.component';

type Report = 'courses' | 'people';
/** SW72: the lines of each report when both are shown. */
const FIRST = 5;

/**
 * SW71 "Report" (/report): the numbers of the people below the signed-in person (the same people as
 * the Karyakar page, SW52), as a table for each course and a table for each karyakar. Both can be
 * downloaded as a file for Excel. SW72: both are on the page together, side by side on
 * a wide screen, each with its first 5 lines; "View all" opens one of them (?by=course, ?by=karyakar).
 */
@Component({
  selector: 'app-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkeletonComponent],
  templateUrl: './report.component.html',
  styleUrl: './report.component.scss',
})
export class ReportComponent {
  private readonly api = inject(LearnerApiClient);

  /** The report that is opened with "View all"; null = both. */
  protected readonly view = signal<Report | null>(null);
  protected readonly numberLabel = environment.profileNumberLabel ?? 'Employee ID';

  /** null = not loaded yet. */
  protected readonly courses = signal<TeamCourse[] | null>(null);
  protected readonly coursesFailed = signal(false);
  /** All courses together. A person with two courses is counted for both. */
  protected readonly sum = computed(() => {
    const list = this.courses() ?? [];
    const add = (pick: (c: TeamCourse) => number) => list.reduce((n, c) => n + pick(c), 0);
    return { courses: list.length, given: add((c) => c.people), completed: add((c) => c.completed), late: add((c) => c.late) };
  });

  protected readonly search = signal('');
  /** null = every designation. */
  protected readonly designationId = signal<number | null>(null);
  protected readonly team = signal<TeamResponse | null>(null);
  protected readonly items = signal<TeamMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly moreFailed = signal(false);
  protected readonly hasMore = computed(() => this.items().length < (this.team()?.totalItems ?? 0));
  /** The opened people, with their courses. */
  protected readonly opened = signal<Record<string, TeamMemberCourse[] | 'loading' | 'failed'>>({});

  protected readonly shownCourses = computed(() => (this.view() ? this.courses() : this.courses()?.slice(0, FIRST)) ?? []);
  protected readonly shownItems = computed(() => (this.view() ? this.items() : this.items().slice(0, FIRST)));

  /** "Access ended" is a column only when somebody has it: half a page has little room. */
  protected readonly ended = computed(() => ({ courses: this.shownCourses().some((c) => c.ended), people: this.shownItems().some((m) => m.courses.ended) }));

  protected readonly downloading = signal<Report | null>(null);
  protected readonly downloadFailed = signal<Report | null>(null);

  private page = 1;
  /** Answers of an older search or filter are dropped. */
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.loadCourses();
    void this.reload();
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const by = q.get('by');
      this.view.set(by === 'course' ? 'courses' : by === 'karyakar' ? 'people' : null);
      this.downloadFailed.set(null);
      this.opened.set({});
      // The search and the filter are only on the page of all karyakar.
      if (!this.view() && (this.search() || this.designationId() !== null)) this.reset();
    });
  }

  /** Nothing to download while the report is loading, failed or empty. */
  protected canDownload(report: Report): boolean {
    return report === 'courses' ? !this.coursesFailed() && !!this.courses()?.length : !this.loading() && !this.error() && !!this.items().length;
  }

  protected async loadCourses(): Promise<void> {
    this.coursesFailed.set(false);
    try {
      this.courses.set((await this.api.getTeamCourses()).items);
    } catch {
      this.coursesFailed.set(true);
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
      const res = await this.api.getTeam({ ...this.filter(), page: 1 });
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
      const res = await this.api.getTeam({ ...this.filter(), page: this.page + 1 });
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

  protected reset(): void {
    this.search.set('');
    this.designationId.set(null);
    void this.reload();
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

  /** The file has every line of the report, not only the loaded ones, with the search and the filter. */
  protected async download(report: Report): Promise<void> {
    if (this.downloading()) return;
    this.downloading.set(report);
    this.downloadFailed.set(null);
    try {
      const blob = await this.api.getTeamReport(report, report === 'people' ? this.filter() : undefined);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const d = new Date();
      const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
      a.download = `${report === 'people' ? 'karyakar' : 'course'}-report-${day}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      this.downloadFailed.set(report);
    } finally {
      this.downloading.set(null);
    }
  }

  protected percent(part: number, all: number): number {
    return all ? Math.round((part / all) * 100) : 0;
  }

  protected placeText(p: TeamPost): string {
    return `${p.place.name} (${p.place.kind})`;
  }

  protected stateText(c: TeamMemberCourse): string {
    if (c.state === 'completed') return 'Completed';
    if (c.state === 'not_started') return 'Not opened';
    return c.state === 'ended' ? `${c.percent}% done, access ended` : `${c.percent}% done`;
  }

  private filter() {
    return { q: this.search().trim() || undefined, designationId: this.designationId() ?? undefined };
  }
}

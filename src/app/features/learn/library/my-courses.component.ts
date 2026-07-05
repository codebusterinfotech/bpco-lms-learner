// src/app/features/learn/library/my-courses.component.ts
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LearnerApiClient } from '../data/learner-api.client';
import type { EnrolmentStatus, MyCoursesItem, MyCoursesQuery } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { DurationPipe } from '../shared/pipes/duration.pipe';

type FilterKey = 'all' | 'active' | 'completed' | 'overdue';

/**
 * Expanded My Courses list (the "See all" target, /courses). No dedicated mockup
 * in the packet, so it reuses the library's card language: status filter tabs,
 * search, sort, and course rows with progress + due state. Backed by
 * /learner/my-courses (filterable + paginated).
 */
@Component({
  selector: 'app-my-courses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, SkeletonComponent, DurationPipe],
  template: `
    <div class="mc">
      <header class="mc-head">
        <h1>My Courses</h1>
        <div class="search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
          <input type="search" placeholder="Search courses" [ngModel]="search()" (ngModelChange)="onSearchChange($event)" aria-label="Search courses" />
        </div>
      </header>

      <div class="filters">
        @for (f of filters; track f.key) {
          <button type="button" class="filter" [class.filter--on]="filter() === f.key" (click)="setFilter(f.key)">{{ f.label }}</button>
        }
      </div>

      @if (loading()) {
        <div class="rows">
          @for (s of [0, 1, 2, 3, 4]; track s) { <app-skeleton height="76px" radius="12px" /> }
        </div>
      } @else if (error()) {
        <div class="state-box"><p>We couldn't load your courses.</p><button type="button" class="retry" (click)="reload()">Try again</button></div>
      } @else if (items().length === 0) {
        <div class="state-box"><p>No courses match your filters.</p>@if (filter() !== 'all' || search()) { <button type="button" class="retry" (click)="resetFilters()">Reset filters</button> }</div>
      } @else {
        <div class="rows">
          @for (c of items(); track c.enrolment_id) {
            <a class="row" [routerLink]="['/courses', c.enrolment_id]">
              <span class="tile" [class]="'grad-' + gradient(c.course.id)">
                @if (coverOk(c.course)) {
                  <img class="card-cover-img" [src]="c.course.cover_image_url!" alt="" loading="lazy" (error)="onCoverError(c.course.id)" />
                } @else {
                  {{ initials(c.course.title) }}
                }
              </span>
              <div class="row-main">
                <div class="row-top">
                  <span class="row-cat">{{ c.course.category.name }}</span>
                  <span class="row-title">{{ c.course.title }}</span>
                </div>
                <div class="row-prog">
                  <span class="mini-bar"><span [style.width.%]="c.progress_percent"></span></span>
                  <span class="row-pct">{{ c.progress_percent }}% · {{ c.lessons_completed_count }}/{{ c.total_required_lessons }} lessons · {{ c.course.duration_estimate_minutes | learnerDuration }}</span>
                </div>
              </div>
              <span class="row-status" [class]="'row-status--' + statusTone(c)">{{ statusLabel(c) }}</span>
            </a>
          }
        </div>
        @if (hasMore()) {
          <button type="button" class="load-more" (click)="loadMore()" [disabled]="loadingMore()">
            {{ loadingMore() ? 'Loading…' : 'Load more' }}
          </button>
        }
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; background: var(--page-bg, #fafaf7); min-height: 100%; }
      .mc { max-width: 880px; margin: 0 auto; padding: var(--space-6) var(--space-6) var(--space-12); }
      .mc-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-5); }
      h1 { font-size: 1.5rem; font-weight: 800; color: var(--text, #0f172a); }
      .search { display: flex; align-items: center; gap: 8px; background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); border-radius: 999px; padding: 8px 14px; min-width: 220px; }
      .search svg { width: 16px; height: 16px; color: var(--text-soft, #94a3b8); flex: 0 0 auto; }
      .search input { border: none; outline: none; background: transparent; font: inherit; font-size: 0.9rem; width: 100%; color: var(--text); }
      .filters { display: flex; gap: 8px; margin-bottom: var(--space-5); overflow-x: auto; scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
      .filter { flex: 0 0 auto; padding: 7px 15px; border-radius: 999px; border: 1px solid var(--border); background: var(--card-bg); font-size: 0.82rem; font-weight: 600; color: var(--text-muted, #64748b); cursor: pointer; transition: all var(--transition-base, 150ms ease-out); }
      .filter--on { background: var(--brand, #ea580c); border-color: var(--brand, #ea580c); color: #fff; }
      .rows { display: flex; flex-direction: column; gap: 10px; }
      .row { display: flex; align-items: center; gap: 14px; padding: 14px 16px; background: var(--card-bg, #fff); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--shadow-sm); transition: box-shadow var(--transition-base); &:hover { box-shadow: var(--shadow-md); } }
      .tile { position: relative; overflow: hidden; flex: 0 0 auto; width: 46px; height: 46px; border-radius: 11px; display: grid; place-items: center; color: #fff; font-weight: 800; }
      /* Real course cover photo (L01): fills the tile, else the branded gradient + initials. */
      .card-cover-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; z-index: 0; }
      .grad-0 { background: linear-gradient(135deg, #4f46e5, #4338ca); }
      .grad-1 { background: linear-gradient(135deg, #059669, #047857); }
      .grad-2 { background: linear-gradient(135deg, #e11d48, #9f1239); }
      .grad-3 { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
      .grad-4 { background: linear-gradient(135deg, #d97706, #b45309); }
      .grad-5 { background: linear-gradient(135deg, #0d9488, #0f766e); }
      .row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
      .row-top { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
      .row-cat { font-size: 0.6rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-soft, #94a3b8); flex: 0 0 auto; }
      .row-title { font-size: 0.95rem; font-weight: 700; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .row-prog { display: flex; align-items: center; gap: 10px; }
      .mini-bar { width: 90px; height: 4px; border-radius: 999px; background: var(--surface-alt, #f1f5f9); overflow: hidden; flex: 0 0 auto; span { display: block; height: 100%; background: var(--brand, #ea580c); } }
      .row-pct { font-size: 0.74rem; color: var(--text-muted); }
      .row-status { flex: 0 0 auto; font-size: 0.7rem; font-weight: 700; padding: 5px 11px; border-radius: 999px; }
      .row-status--active { background: #dbeafe; color: #1e40af; }
      .row-status--completed { background: #d1fae5; color: #047857; }
      .row-status--overdue { background: #fee2e2; color: #b91c1c; }
      .row-status--other { background: #f1f5f9; color: #475569; }
      .load-more { margin: var(--space-5) auto 0; display: block; padding: 9px 22px; border-radius: 999px; border: 1px solid var(--border-strong, #d6d3d1); background: var(--card-bg); font-weight: 600; cursor: pointer; }
      .state-box { text-align: center; padding: var(--space-12) var(--space-4); color: var(--text-muted); }
      .retry { margin-top: var(--space-3); padding: 8px 18px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--card-bg); font-weight: 600; cursor: pointer; }
      @media (max-width: 768px) { .mc { padding: var(--space-4) var(--space-4) var(--space-10); } .row-pct { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
    `,
  ],
})
export class MyCoursesComponent {
  private readonly api = inject(LearnerApiClient);

  protected readonly filters: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'In progress' },
    { key: 'completed', label: 'Completed' },
    { key: 'overdue', label: 'Overdue' },
  ];

  protected readonly filter = signal<FilterKey>('all');
  protected readonly search = signal('');
  protected readonly items = signal<MyCoursesItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal(false);
  private readonly page = signal(1);
  private readonly totalPages = signal(1);
  protected readonly hasMore = computed(() => this.page() < this.totalPages());

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Honour a ?filter= deep-link from the library "See all" links.
    const q = inject(ActivatedRoute).snapshot.queryParamMap.get('filter');
    if (q === 'active' || q === 'completed' || q === 'overdue' || q === 'all') this.filter.set(q);
    void this.reload();
  }

  private query(page: number): MyCoursesQuery {
    const f = this.filter();
    return {
      status: f === 'active' ? ['active'] : f === 'completed' ? ['completed'] : undefined,
      is_overdue: f === 'overdue' ? true : undefined,
      search: this.search().trim() || undefined,
      page,
    };
  }

  protected async reload(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.page.set(1);
    try {
      const res = await this.api.getMyCourses(this.query(1));
      this.items.set(res.data);
      this.totalPages.set(res.pagination.total_pages);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadMore(): Promise<void> {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    try {
      const next = this.page() + 1;
      const res = await this.api.getMyCourses(this.query(next));
      this.items.update((cur) => [...cur, ...res.data]);
      this.page.set(next);
      this.totalPages.set(res.pagination.total_pages);
    } catch {
      /* keep current list */
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected setFilter(key: FilterKey): void {
    if (this.filter() === key) return;
    this.filter.set(key);
    void this.reload();
  }

  protected onSearchChange(v: string): void {
    this.search.set(v);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.reload(), 350);
  }

  protected resetFilters(): void {
    this.search.set('');
    this.filter.set('all');
    void this.reload();
  }

  // ---- cover images ---------------------------------------------------------
  /** Course ids whose cover image failed to load → fall back to the gradient tile. */
  protected readonly coverFailed = signal<ReadonlySet<string>>(new Set<string>());
  /** Show the cover photo only when a URL exists and hasn't previously failed. */
  protected coverOk(course: { id: string; cover_image_url: string | null }): boolean {
    return !!course.cover_image_url && !this.coverFailed().has(course.id);
  }
  /** (error) handler: record the failed course id so the gradient + initials show. */
  protected onCoverError(id: string): void {
    this.coverFailed.update((s) => {
      if (s.has(id)) return s;
      const next = new Set(s);
      next.add(id);
      return next;
    });
  }

  // ---- helpers --------------------------------------------------------------
  protected gradient(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % 6;
  }
  protected initials(title: string): string {
    const w = title.trim().split(/\s+/).filter(Boolean);
    return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w[w.length - 1]?.[0] ?? '') : (w[0]?.[1] ?? ''))).toUpperCase() || '?';
  }
  protected statusTone(c: MyCoursesItem): 'active' | 'completed' | 'overdue' | 'other' {
    if (c.is_overdue) return 'overdue';
    const s: EnrolmentStatus = c.status;
    return s === 'active' ? 'active' : s === 'completed' ? 'completed' : 'other';
  }
  protected statusLabel(c: MyCoursesItem): string {
    if (c.is_overdue) return 'Overdue';
    if (c.status === 'completed') return 'Completed';
    if (c.status === 'active') return c.progress_percent > 0 ? 'In progress' : 'Not started';
    return c.status.charAt(0).toUpperCase() + c.status.slice(1);
  }
}

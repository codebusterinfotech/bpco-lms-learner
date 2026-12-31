// src/app/features/learn/library/my-courses.component.ts
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { activeStatusLabel } from './home-view';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LearnerApiClient } from '../data/learner-api.client';
import type { EnrolmentStatus, MyCoursesItem, MyCoursesQuery } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { DurationPipe } from '../shared/pipes/duration.pipe';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import { lessonProgressText } from '../shared/lesson-progress-text';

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
  imports: [MetaLinePipe, FormsModule, RouterLink, SkeletonComponent, DurationPipe],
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
        <div class="mc-grid">
          @for (s of [0, 1, 2, 3, 4, 5]; track s) { <app-skeleton height="192px" radius="14px" /> }
        </div>
      } @else if (error()) {
        <div class="state-box"><p>We couldn't load your courses.</p><button type="button" class="retry" (click)="reload()">Try again</button></div>
      } @else if (items().length === 0) {
        <div class="state-box"><p>No courses match your filters.</p>@if (filter() !== 'all' || search()) { <button type="button" class="retry" (click)="resetFilters()">Reset filters</button> }</div>
      } @else {
        <div class="mc-grid">
          @for (c of items(); track c.enrolment_id) {
            <a class="mc-card" [routerLink]="['/courses', c.enrolment_id]">
              <div class="mc-card__cover" [class]="'grad-' + gradient(c.course.id)">
                @if (coverOk(c.course)) {
                  <img class="card-cover-img" [src]="c.course.cover_image_url!" alt="" loading="lazy" (error)="onCoverError(c.course.id)" />
                }
                @if (c.course.category?.name; as cat) { <span class="mc-card__cat">{{ cat }}</span> }
                <span class="mc-card__pct">{{ c.progress_percent }}%</span>
              </div>
              <div class="mc-card__body">
                <h3 class="mc-card__title">{{ c.course.title }}</h3>
                <div class="mc-card__bar"><span [style.width.%]="c.progress_percent"></span></div>
                <span class="mc-card__meta">{{ [lessonsText(c), (c.course.duration_estimate_minutes | learnerDuration)] | learnerMetaLine }}</span>
                <span class="mc-card__status" [class]="'mc-card__status--' + statusTone(c)">{{ statusLabel(c) }}</span>
              </div>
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
      /* Course cards — same visual language as the home-page cards (cover header
         with category + percent over a branded gradient/photo, then a body with
         title, progress bar, meta and a status chip). */
      .mc-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
      .mc-card { display: flex; flex-direction: column; background: var(--card-bg, #fff); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; box-shadow: var(--shadow-sm); transition: transform var(--transition-base, 150ms ease-out), box-shadow var(--transition-base); &:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); } }
      .mc-card__cover { position: relative; min-height: 96px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; color: #fff; }
      /* Real course cover photo (L01) fills the cover; the branded gradient shows otherwise. */
      .card-cover-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0; }
      /* Legibility scrim painted over a real photo only (the gradients are dark enough alone). */
      .mc-card__cover:has(> img.card-cover-img)::after { content: ''; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: linear-gradient(180deg, rgba(15, 23, 42, 0.42) 0%, rgba(15, 23, 42, 0.12) 45%, rgba(15, 23, 42, 0.5) 100%); }
      .grad-0 { background: linear-gradient(135deg, #4f46e5, #4338ca); }
      .grad-1 { background: linear-gradient(135deg, #059669, #047857); }
      .grad-2 { background: linear-gradient(135deg, #e11d48, #9f1239); }
      .grad-3 { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
      .grad-4 { background: linear-gradient(135deg, #d97706, #b45309); }
      .grad-5 { background: linear-gradient(135deg, #0d9488, #0f766e); }
      .mc-card__cat { position: relative; z-index: 1; align-self: flex-start; max-width: 100%; padding: 3px 8px; border-radius: 5px; background: rgba(255, 255, 255, 0.9); color: var(--text); font-size: 0.58rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .mc-card__pct { position: relative; z-index: 1; align-self: flex-end; font-size: 1.4rem; font-weight: 800; line-height: 1; letter-spacing: -0.015em; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.28); }
      .mc-card__body { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px 13px 14px; }
      .mc-card__title { font-size: 0.9rem; font-weight: 700; color: var(--text); line-height: 1.3; letter-spacing: -0.005em; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .mc-card__bar { width: 100%; height: 4px; border-radius: 999px; background: var(--surface-alt, #f1f5f9); overflow: hidden; span { display: block; height: 100%; background: var(--brand, #ea580c); border-radius: 999px; } }
      .mc-card__meta { max-width: 100%; font-size: 0.72rem; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .mc-card__status { margin-top: auto; font-size: 0.68rem; font-weight: 700; padding: 4px 10px; border-radius: 999px; }
      .mc-card__status--active { background: #dbeafe; color: #1e40af; }
      .mc-card__status--completed { background: #d1fae5; color: #047857; }
      .mc-card__status--overdue { background: #fee2e2; color: #b91c1c; }
      .mc-card__status--other { background: #f1f5f9; color: #475569; }
      .load-more { margin: var(--space-5) auto 0; display: block; padding: 9px 22px; border-radius: 999px; border: 1px solid var(--border-strong, #d6d3d1); background: var(--card-bg); font-weight: 600; cursor: pointer; }
      .state-box { text-align: center; padding: var(--space-12) var(--space-4); color: var(--text-muted); }
      .retry { margin-top: var(--space-3); padding: 8px 18px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--card-bg); font-weight: 600; cursor: pointer; }
      @media (max-width: 768px) { .mc { padding: var(--space-4) var(--space-4) var(--space-10); } .mc-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; } }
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

  /** LF81: the same wording as Home and the course page ("1 of 1 lesson", "1 of 3 required lessons"). */
  protected lessonsText(c: MyCoursesItem): string {
    return lessonProgressText(c.lessons_completed_count, c.total_required_lessons, c.course.lesson_count > c.total_required_lessons);
  }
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
      started: f === 'active' ? true : undefined, // SW69: not the ones labelled "Not started"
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
  protected statusTone(c: MyCoursesItem): 'active' | 'completed' | 'overdue' | 'other' {
    if (c.is_overdue) return 'overdue';
    const s: EnrolmentStatus = c.status;
    return s === 'active' ? 'active' : s === 'completed' ? 'completed' : 'other';
  }
  protected statusLabel(c: MyCoursesItem): string {
    if (c.is_overdue) return 'Overdue';
    if (c.status === 'completed') return 'Completed';
    if (c.status === 'active') return activeStatusLabel(c); // OP231: "Started" for an opened course at 0%
    return c.status.charAt(0).toUpperCase() + c.status.slice(1);
  }
}

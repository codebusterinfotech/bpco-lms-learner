// src/app/features/learn/course/curriculum-tree.component.ts
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LessonNode, LockReason, ModuleNode } from '../models/learner.models';
import { ContentPillComponent } from '../shared/components/content-pill.component';
import { CONTENT_TYPE_META, formatClipLength, formatDurationMinutes } from '../tokens/content-types';
import * as dates from '../../../shared/format/dates';
import { moduleCountText } from '../shared/lesson-progress-text';

/**
 * Reusable module→lesson accordion (L02 desktop left pane, M02 mobile curriculum,
 * and the M03c lesson-runtime drawer). Renders per-lesson status + content pill +
 * drip lock state; the current lesson gets an orange left bar. Locked lessons are
 * still clickable (→ L13 locked view). A module whose lessons are all locked renders
 * a locked header (greyed badge + padlock on desktop / "Unlocks {date}" chip on
 * mobile). Modules auto-expand around the current lesson; while a search query is
 * active every module holding a match expands and its header shows an "(N matches)"
 * annotation (prior expand state is restored when the query clears).
 */
@Component({
  selector: 'app-curriculum-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, ContentPillComponent],
  template: `
    <div class="tree" [class.tree--drawer]="variant() === 'drawer'">
      @for (m of modules(); track m.id) {
        <div class="mod" [class.mod--current]="hasLesson(m, currentLessonId())">
          <button type="button" class="mod-head" (click)="toggle(m.id)" [attr.aria-expanded]="isOpen(m)">
            <span class="mod-badge" [class]="'mod-badge--' + (isModuleLocked(m) ? 'locked' : m.status)">
              @if (m.status === 'completed') {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              } @else { {{ m.position }} }
            </span>
            <span class="mod-info">
              <span class="mod-title" [class.mod-title--locked]="isModuleLocked(m)">{{ m.title }}</span>
            </span>
            @if (searching()) {
              <span class="mod-matches">({{ matchLabel(m) }})</span>
            } @else if (isModuleLocked(m)) {
              <!-- Desktop (L02): padlock replaces the count. Mobile (M02): "Unlocks {date}" chip. -->
              <svg class="mod-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
              @if (moduleUnlockAt(m); as u) {
                <span class="mod-lock-chip">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                  Unlocks {{ u | date: 'd MMM' }}
                </span>
              } @else {
                <span class="mod-lock-chip">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                  Locked
                </span>
              }
            } @else {
              <span class="mod-count">{{ countText(m) }}</span>
            }
            <svg class="mod-chev" [class.mod-chev--open]="isOpen(m)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
          </button>

          @if (isOpen(m)) {
            <div class="lessons">
              @for (l of m.lessons; track l.id) {
                <a
                  class="lrow"
                  [class.lrow--current]="l.id === currentLessonId()"
                  [class.lrow--locked]="l.locked"
                  [class.lrow--done]="l.status === 'completed'"
                  [routerLink]="['/courses', enrolmentId(), 'lessons', l.id]"
                  (click)="lessonPicked.emit(l.id)"
                >
                  <span class="lstatus" aria-hidden="true">
                    @if (l.status === 'completed') {
                      <svg class="ic-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12" /></svg>
                    } @else if (l.locked) {
                      <svg class="ic-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                    } @else if (l.id === currentLessonId()) {
                      <span class="dot dot--current"></span>
                    } @else {
                      <span class="dot dot--idle"></span>
                    }
                  </span>
                  <app-content-pill [type]="l.content_type" [showLabel]="false" />
                  <span class="linfo">
                    <span class="ltitle">{{ l.title }}</span>
                    <!-- OP201 (DEC-218 Q10): optional lessons are marked; they never count towards progress. -->
                    @if (!l.is_required) { <span class="opt-tag">Optional</span> }
                    <span class="lmeta">
                      @if (l.locked) {
                        <span class="lock-copy">{{ lockCopy(l) }}</span>
                      } @else {
                        {{ typeLabel(l) }}@if (lengthLabel(l); as len) { · {{ len }} }
                        @if (l.best_score_percent != null) { · {{ l.best_score_percent }}% }
                      }
                    </span>
                  </span>
                  @if (l.locked) {
                    <svg class="lrow-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                  }
                </a>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .tree { display: flex; flex-direction: column; }
      .mod { border-bottom: 1px solid var(--border, #ece5d8); }
      .mod-head { display: flex; align-items: center; gap: 10px; width: 100%; padding: 14px 4px; background: none; border: none; text-align: left; cursor: pointer; }
      .mod-badge { flex: 0 0 auto; width: 26px; height: 26px; border-radius: 999px; display: grid; place-items: center; font-size: 0.72rem; font-weight: 700; svg { width: 14px; height: 14px; } }
      .mod-badge--completed { background: #d1fae5; color: #047857; }
      .mod-badge--in_progress { background: var(--brand-bg, #fff1da); color: var(--brand, #ea580c); }
      .mod-badge--not_started { background: var(--surface-alt, #f1f5f9); color: var(--text-soft, #94a3b8); }
      .mod-badge--locked { background: var(--surface-alt, #f1f5f9); color: var(--border-strong, #cbd5e1); }
      .mod-info { flex: 1; min-width: 0; }
      .mod-title { font-size: 0.88rem; font-weight: 600; color: var(--text, #0f172a); }
      .mod-title--locked { color: var(--text-soft, #94a3b8); }
      .mod-count { flex: 0 0 auto; font-size: 0.72rem; font-weight: 600; color: var(--text-muted, #64748b); }
      .mod-matches { flex: 0 0 auto; font-size: 0.72rem; font-weight: 600; color: var(--text-muted, #64748b); }
      .mod-lock { flex: 0 0 auto; width: 16px; height: 16px; color: var(--text-soft, #94a3b8); }
      .mod-lock-chip { display: none; flex: 0 0 auto; align-items: center; gap: 4px; font-size: 0.625rem; font-weight: 700; padding: 3px 7px; background: var(--surface-alt, #f1f5f9); color: var(--text-soft, #94a3b8); border-radius: 5px; letter-spacing: 0.02em; white-space: nowrap; svg { width: 10px; height: 10px; } }
      .mod-chev { width: 16px; height: 16px; color: var(--text-soft, #94a3b8); transition: transform 180ms ease-out; }
      .mod-chev--open { transform: rotate(90deg); }
      .lessons { display: flex; flex-direction: column; padding-bottom: 6px; }
      .lrow { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 8px; position: relative; }
      .lrow:hover { background: var(--lesson-row-hover-bg, #f5f0e4); }
      .lrow--current { background: var(--lesson-row-active-bg, #fff1da); }
      .lrow--current::before { content: ''; position: absolute; left: -4px; top: 6px; bottom: 6px; width: 3px; border-radius: 999px; background: var(--brand, #ea580c); }
      .lrow--locked { cursor: default; }
      .lstatus { flex: 0 0 auto; width: 20px; display: grid; place-items: center; }
      .ic-done { width: 16px; height: 16px; color: #047857; }
      .ic-lock { width: 15px; height: 15px; color: var(--text-soft, #94a3b8); }
      .dot { width: 9px; height: 9px; border-radius: 999px; }
      .dot--current { background: var(--brand, #ea580c); box-shadow: 0 0 0 3px var(--brand-bg, #fff1da); }
      .dot--idle { border: 2px solid var(--border-strong, #d6d3d1); }
      .linfo { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .ltitle { font-size: 0.82rem; font-weight: 600; color: var(--text, #0f172a); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .lrow--locked .ltitle { color: var(--text-soft, #94a3b8); }
      .lrow--done .ltitle { color: var(--text-muted, #64748b); }
      .lmeta { font-size: 0.7rem; color: var(--text-muted, #64748b); }
      .opt-tag { align-self: flex-start; font-size: 0.625rem; font-weight: 700; line-height: 1; padding: 3px 6px; margin: 1px 0 2px; border-radius: 5px; background: var(--surface-alt, #f1f5f9); color: var(--text-muted, #64748b); letter-spacing: 0.02em; }
      .lock-copy { color: #b45309; font-weight: 600; }
      .lrow-lock { width: 14px; height: 14px; color: var(--text-soft, #94a3b8); flex: 0 0 auto; }
      .tree--drawer .mod-head { padding: 16px 4px; }
      /* Mobile (M02): swap the desktop padlock for the "Unlocks {date}" lock-chip. */
      @media (max-width: 767px) {
        .mod-lock { display: none; }
        .mod-lock-chip { display: inline-flex; }
      }
      /* The lesson page's drawer is also used on tablets (<=1023px): same chip there. */
      @media (max-width: 1023px) {
        .tree--drawer .mod-lock { display: none; }
        .tree--drawer .mod-lock-chip { display: inline-flex; }
      }
    `,
  ],
})
export class CurriculumTreeComponent {
  readonly modules = input.required<ModuleNode[]>();
  readonly enrolmentId = input.required<string>();
  readonly currentLessonId = input<string | null>(null);
  readonly variant = input<'pane' | 'drawer'>('pane');
  /** Active curriculum-search query (drives per-module match counts + expand-all). */
  readonly searchQuery = input<string>('');
  readonly lessonPicked = output<string>();

  private readonly openIds = signal<Set<string>>(new Set());
  private userTouched = false;

  /** True while the learner is searching; expands every matching module. */
  protected readonly searching = computed(() => this.searchQuery().trim().length > 0);

  constructor() {
    // Auto-expand the module holding the current lesson (or the first in-progress
    // one) until the learner manually toggles something.
    effect(() => {
      const mods = this.modules();
      const cur = this.currentLessonId();
      if (this.userTouched || mods.length === 0) return;
      const target =
        mods.find((m) => this.hasLesson(m, cur)) ??
        mods.find((m) => m.status === 'in_progress') ??
        mods[0];
      this.openIds.set(new Set(target ? [target.id] : []));
    });
  }

  protected isOpen(m: ModuleNode): boolean {
    // During search, force-open every module that holds a match; otherwise the
    // openIds set (seeded by the effect / toggled by the learner) governs. Because
    // search never mutates openIds, the prior expand state returns once it clears.
    if (this.searching()) return this.moduleMatchCount(m) > 0;
    return this.openIds().has(m.id);
  }
  protected toggle(id: string): void {
    this.userTouched = true;
    this.openIds.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  protected hasLesson(m: ModuleNode, lessonId: string | null): boolean {
    return lessonId != null && m.lessons.some((l) => l.id === lessonId);
  }
  /**
   * A module is locked when it has lessons and every one of them is locked.
   * ModuleNode carries no lock field of its own, so this mirrors the sibling
   * course-shell `moduleLocked` derivation to keep both views in agreement.
   */
  protected isModuleLocked(m: ModuleNode): boolean {
    return m.lessons.length > 0 && m.lessons.every((l) => l.locked);
  }
  /** Earliest lesson unlock date in the module (drives the mobile lock-chip). */
  protected moduleUnlockAt(m: ModuleNode): string | null {
    let earliest: string | null = null;
    for (const l of m.lessons) {
      if (l.unlock_at && (earliest === null || l.unlock_at < earliest)) earliest = l.unlock_at;
    }
    return earliest;
  }
  /** Number of lessons in the module whose title matches the active search query. */
  protected moduleMatchCount(m: ModuleNode): number {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return 0;
    return m.lessons.filter((l) => l.title.toLowerCase().includes(q)).length;
  }
  protected matchLabel(m: ModuleNode): string {
    const n = this.moduleMatchCount(m);
    return `${n} ${n === 1 ? 'match' : 'matches'}`;
  }
  /** OP201: "1 / 3 required" when the module also has optional lessons. */
  protected countText(m: ModuleNode): string {
    return moduleCountText(m.lessons_completed, m.total_required_lessons, m.lessons.some((l) => !l.is_required));
  }
  protected typeLabel(l: LessonNode): string {
    return CONTENT_TYPE_META[l.content_type].label;
  }
  /** LF28: the real clip length for video/audio (same words as the lesson page), else the estimate. */
  protected lengthLabel(l: LessonNode): string {
    if (l.media_duration_seconds) return formatClipLength(l.media_duration_seconds);
    return formatDurationMinutes(l.duration_estimate_minutes);
  }
  protected lockCopy(l: LessonNode): string {
    const r: LockReason | null = l.lock_reason;
    switch (r) {
      case 'prev_lesson_incomplete':
        return 'Complete prior lesson';
      case 'prev_module_incomplete':
        return 'Complete previous module';
      case 'unlocks_on_date':
      case 'prev_lesson_and_date':
        return l.unlock_at ? `Unlocks ${dates.formatDate(l.unlock_at)}` /* LF44 */ : 'Locked';
      case 'access_ended':
        return 'Access ended'; // SEC69
      default:
        return 'Locked';
    }
  }
}

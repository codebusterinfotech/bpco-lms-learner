// src/app/features/learn/course/curriculum-tree.component.ts
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LessonNode, LockReason, ModuleNode } from '../models/learner.models';
import { ContentPillComponent } from '../shared/components/content-pill.component';
import { DurationPipe } from '../shared/pipes/duration.pipe';
import { CONTENT_TYPE_META } from '../tokens/content-types';

/**
 * Reusable module→lesson accordion (L02 desktop left pane, M02 mobile curriculum,
 * and the M03c lesson-runtime drawer). Renders per-lesson status + content pill +
 * drip lock state; the current lesson gets an orange left bar. Locked lessons are
 * still clickable (→ L13 locked view). Modules auto-expand around the current lesson.
 */
@Component({
  selector: 'app-curriculum-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ContentPillComponent, DurationPipe],
  template: `
    <div class="tree" [class.tree--drawer]="variant() === 'drawer'">
      @for (m of modules(); track m.id) {
        <div class="mod" [class.mod--current]="hasLesson(m, currentLessonId())">
          <button type="button" class="mod-head" (click)="toggle(m.id)" [attr.aria-expanded]="isOpen(m.id)">
            <span class="mod-badge" [class]="'mod-badge--' + m.status">
              @if (m.status === 'completed') {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              } @else { {{ m.position }} }
            </span>
            <span class="mod-info">
              <span class="mod-title">{{ m.title }}</span>
            </span>
            <span class="mod-count">{{ m.lessons_completed }} / {{ m.total_required_lessons }}</span>
            <svg class="mod-chev" [class.mod-chev--open]="isOpen(m.id)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
          </button>

          @if (isOpen(m.id)) {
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
                    <span class="lmeta">
                      @if (l.locked) {
                        <span class="lock-copy">{{ lockCopy(l) }}</span>
                      } @else {
                        {{ typeLabel(l) }}@if (l.duration_estimate_minutes) { · {{ l.duration_estimate_minutes | learnerDuration }} }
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
      .mod-info { flex: 1; min-width: 0; }
      .mod-title { font-size: 0.88rem; font-weight: 600; color: var(--text, #0f172a); }
      .mod-count { flex: 0 0 auto; font-size: 0.72rem; font-weight: 600; color: var(--text-muted, #64748b); }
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
      .lock-copy { color: #b45309; font-weight: 600; }
      .lrow-lock { width: 14px; height: 14px; color: var(--text-soft, #94a3b8); flex: 0 0 auto; }
      .tree--drawer .mod-head { padding: 16px 4px; }
    `,
  ],
})
export class CurriculumTreeComponent {
  readonly modules = input.required<ModuleNode[]>();
  readonly enrolmentId = input.required<string>();
  readonly currentLessonId = input<string | null>(null);
  readonly variant = input<'pane' | 'drawer'>('pane');
  readonly lessonPicked = output<string>();

  private readonly openIds = signal<Set<string>>(new Set());
  private userTouched = false;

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

  protected isOpen(id: string): boolean {
    return this.openIds().has(id);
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
  protected typeLabel(l: LessonNode): string {
    return CONTENT_TYPE_META[l.content_type].label;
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
        return l.unlock_at ? `Unlocks ${new Date(l.unlock_at).toLocaleDateString()}` : 'Locked';
      default:
        return 'Locked';
    }
  }
}

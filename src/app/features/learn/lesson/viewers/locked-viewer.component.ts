// src/app/features/learn/lesson/viewers/locked-viewer.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LessonFetchResponse, LessonLockedResponse } from '../../models/learner.models';
import { ContentPillComponent } from '../../shared/components/content-pill.component';

/**
 * Locked lesson view (L13). Shows why the lesson is locked (drip reason / unlock
 * date), a prerequisites checklist with completion state, and a CTA to the next
 * incomplete prerequisite.
 */
@Component({
  selector: 'app-locked-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ContentPillComponent],
  template: `
    @if (locked(); as l) {
      <div class="lock">
        <div class="lock-hero">
          <div class="lock-emblem" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          </div>
          <h2 class="lock-title">This lesson is locked</h2>
          <p class="lock-copy">{{ copy(l) }}</p>

          @if (l.prerequisites.length) {
          <div class="prereq-card">
            <div class="prereq-head">
              <span>Prerequisites</span>
              <span class="prereq-frac">{{ l.prerequisites_progress.completed }} of {{ l.prerequisites_progress.total }} done</span>
            </div>
            <ul class="prereq-list">
              @for (p of l.prerequisites; track p.id) {
                <li class="prereq-row" [class.prereq-row--done]="p.completed">
                  <span class="prereq-check" [class.is-done]="p.completed" aria-hidden="true">
                    @if (p.completed) {
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12" /></svg>
                    }
                  </span>
                  <app-content-pill [type]="p.content_type" [showLabel]="false" />
                  <span class="prereq-title">{{ p.title }}</span>
                </li>
              }
            </ul>
          </div>
          }
        </div>

        @if (nextPrereqId(); as pid) {
          <a class="lock-cta" [routerLink]="['/courses', enrolmentId(), 'lessons', pid]">Go to next prerequisite ›</a>
        }
        <a class="lock-secondary" [routerLink]="['/courses', enrolmentId()]">Back to course</a>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }
      .lock { max-width: 560px; margin: 0 auto; padding: var(--space-8) var(--space-4); text-align: center; }
      /* Elevated hero card (L13): icon + title + reason + prereqs sit on one raised white panel. */
      .lock-hero { background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); border-radius: 14px; padding: 44px 32px 38px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
      .lock-emblem { width: 84px; height: 84px; margin: 0 auto var(--space-4); border-radius: 20px; display: grid; place-items: center; background: linear-gradient(135deg, #f1f5f9 0%, #cbd5e1 100%); border: 1px solid #94a3b8; color: #334155; box-shadow: 0 10px 20px rgba(100, 116, 139, 0.24); svg { width: 40px; height: 40px; } }
      .lock-title { font-size: 1.375rem; font-weight: 800; color: var(--text, #0f172a); letter-spacing: -0.01em; }
      .lock-copy { margin-top: 8px; font-size: 0.94rem; color: var(--text-muted, #64748b); line-height: 1.6; max-width: 480px; margin-left: auto; margin-right: auto; }
      .prereq-card { margin: var(--space-5) 0 0; text-align: left; background: var(--page-bg, #fafaf7); border: 1px solid var(--border-light, #f5f0e4); border-radius: 12px; overflow: hidden; }
      .prereq-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--border-light, #f5f0e4); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-soft, #94a3b8); }
      .prereq-frac { color: var(--brand, #ea580c); }
      .prereq-list { list-style: none; margin: 0; padding: 6px; }
      .prereq-row { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 8px; }
      .prereq-check { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 999px; border: 2px solid var(--border-strong, #d6d3d1); display: grid; place-items: center; svg { width: 12px; height: 12px; color: #fff; } }
      .prereq-check.is-done { background: #10b981; border-color: #10b981; }
      .prereq-title { flex: 1; font-size: 0.88rem; font-weight: 600; color: var(--text, #0f172a); }
      .prereq-row--done .prereq-title { color: var(--text-muted, #64748b); }
      .lock-cta { display: inline-block; margin-top: var(--space-2); padding: 12px 22px; background: var(--brand, #ea580c); color: #fff; font-weight: 700; border-radius: 10px; box-shadow: var(--shadow-brand); }
      .lock-secondary { display: block; margin-top: var(--space-4); color: var(--text-muted, #64748b); font-weight: 600; }
    `,
  ],
})
export class LockedViewerComponent {
  readonly data = input.required<LessonFetchResponse>();
  readonly enrolmentId = input.required<string>();

  protected readonly locked = computed<LessonLockedResponse | null>(() => {
    const d = this.data();
    return d.locked ? d : null;
  });

  protected readonly nextPrereqId = computed(() => {
    const l = this.locked();
    if (!l) return null;
    return l.blocking_lesson?.id ?? l.prerequisites.find((p) => !p.completed)?.id ?? null;
  });

  protected copy(l: LessonLockedResponse): string {
    switch (l.lock_reason) {
      case 'prev_lesson_incomplete':
        return l.blocking_lesson
          ? `Complete "${l.blocking_lesson.title}" to unlock this lesson.`
          : 'Complete the previous lesson to unlock this one.';
      case 'prev_module_incomplete':
        return 'Finish the previous module to unlock this lesson.';
      case 'unlocks_on_date':
        return l.unlock_at ? `This lesson unlocks on ${new Date(l.unlock_at).toLocaleDateString()}.` : 'This lesson is not yet available.';
      case 'prev_lesson_and_date':
        return l.unlock_at
          ? `Unlocks on ${new Date(l.unlock_at).toLocaleDateString()} once you've completed the previous lesson.`
          : 'Complete the previous lesson and wait for the unlock date.';
      default:
        return 'This lesson is not yet available.';
    }
  }
}

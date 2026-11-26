// src/app/features/learn/lesson/viewers/locked-viewer.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ClosedAccess, LessonFetchResponse, LessonLockedResponse } from '../../models/learner.models';
import { ContentPillComponent } from '../../shared/components/content-pill.component';
import * as dates from '../../../../shared/format/dates';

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
          <!-- Drip (time-lock) swaps the padlock for a calendar; prerequisite locks keep the padlock. -->
          <div class="lock-emblem" aria-hidden="true">
            @if (drip()) {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            }
          </div>
          @if (drip()) {
            <h2 class="lock-title">Unlocks on {{ unlockDate(l) }}</h2>
          } @else if (ended()) {
            <h2 class="lock-title">Access ended</h2>
          } @else {
            <h2 class="lock-title">This lesson is locked</h2>
          }
          <p class="lock-copy">{{ copy(l) }}</p>

          @if (drip()) {
            <div class="lock-date">
              <span class="lock-date-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              </span>
              <span class="lock-date-text">
                <span class="lock-date-label">Unlocks</span>
                <span class="lock-date-when">{{ unlockWhen(l) }}</span>
              </span>
            </div>
          }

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

        @if (ended()) {
          <a class="lock-cta" routerLink="/courses">My Courses ›</a>
        } @else if (nextPrereqId(); as pid) {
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
      /* Drip date/time strip (L13/M13): calendar chip + "Unlocks 4 July, 9:00 AM". */
      .lock-date { display: inline-flex; align-items: center; gap: 14px; margin: var(--space-5) 0 0; padding: 12px 18px 12px 12px; background: var(--brand-bg, #fff7ed); border: 1px solid var(--brand-border, #fed7aa); border-radius: 10px; text-align: left; }
      .lock-date-icon { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 10px; background: #fff; border: 1px solid var(--brand-border, #fed7aa); color: var(--brand, #ea580c); display: grid; place-items: center; svg { width: 20px; height: 20px; } }
      .lock-date-text { display: flex; flex-direction: column; }
      .lock-date-label { font-size: 0.62rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted, #64748b); }
      .lock-date-when { margin-top: 2px; font-size: 0.95rem; font-weight: 800; color: var(--text, #0f172a); }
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
  /** SEC69: the course's "After access ends" setting, for the access-ended wording. */
  readonly closedAccess = input<ClosedAccess>('completed_only');

  protected readonly locked = computed<LessonLockedResponse | null>(() => {
    const d = this.data();
    return d.locked ? d : null;
  });

  /** SEC69: the enrolment is cancelled or expired and this lesson stays closed. */
  protected readonly ended = computed(() => this.locked()?.lock_reason === 'access_ended');

  protected readonly nextPrereqId = computed(() => {
    const l = this.locked();
    if (!l) return null;
    return l.blocking_lesson?.id ?? l.prerequisites.find((p) => !p.completed)?.id ?? null;
  });

  /** Drip / time-lock: unlocks purely on a scheduled date, so the hero swaps to the calendar variant. */
  protected readonly drip = computed(() => {
    const l = this.locked();
    return !!l && l.lock_reason === 'unlocks_on_date' && !!l.unlock_at;
  });

  /** "4 July" — used in the hero title. */
  protected unlockDate(l: LessonLockedResponse): string {
    return dates.formatDayMonthLong(l.unlock_at); // LF44
  }

  /** "4 July, 9:00 AM" — used in the date/time strip. */
  protected unlockWhen(l: LessonLockedResponse): string {
    return dates.formatDayMonthLongTime(l.unlock_at); // LF44
  }

  protected copy(l: LessonLockedResponse): string {
    switch (l.lock_reason) {
      case 'prev_lesson_incomplete':
        return l.blocking_lesson
          ? `Complete "${l.blocking_lesson.title}" to unlock this lesson.`
          : 'Complete the previous lesson to unlock this one.';
      case 'prev_module_incomplete':
        return 'Finish the previous module to unlock this lesson.';
      case 'unlocks_on_date':
        return l.unlock_at
          ? 'Your team scheduled this lesson to open on the date below. Come back then to start.'
          : 'This lesson is not yet available.';
      case 'prev_lesson_and_date':
        return l.unlock_at
          ? `Unlocks on ${dates.formatDate(l.unlock_at)} once you've completed the previous lesson.`
          : 'Complete the previous lesson and wait for the unlock date.';
      case 'access_ended': // SEC69, wording agreed 2026-11-26
        return this.closedAccess() === 'none'
          ? "This course's lessons can no longer be opened."
          : 'Only lessons you completed can still be opened.';
      default:
        return 'This lesson is not yet available.';
    }
  }
}

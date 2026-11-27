// src/app/features/learn/lesson/viewers/quiz-intro-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LearnerApiClient } from '../../data/learner-api.client';
import type {
  AttemptHistoryItem,
  AttemptHistorySummary,
  QuizMeta,
} from '../../models/learner.models';
import * as dates from '../../../../shared/format/dates';

type IntroState = 'fresh' | 'retry' | 'locked' | 'passed';

/**
 * Quiz intro card (L10 intro states). An elevated white hero card with an emerald
 * knowledge-check tile surfaces the quiz stats (pass mark, attempts, time limit)
 * and a "Rules & guidelines" panel derived from the live QuizMeta fields.
 *
 * The visible state is derived from QuizMeta (`introState()`) and enriched, when
 * available, with the attempt-history endpoint (best score, per-attempt rows,
 * retake eligibility). Every state renders structurally from QuizMeta alone; the
 * history call only sharpens copy (scores/dates/rows) and degrades to blank
 * gracefully when empty or unavailable.
 *
 *  - fresh  (attempts_used === 0)          → green info strip + Start CTA
 *  - retry  (failed, attempts remain)      → amber strip, past-attempts, Retake CTA
 *  - locked (failed, no attempts remain)   → red strip, history, locked-info, Back link
 *  - passed (last_attempt_passed === true) → green strip, Back CTA + optional Retake
 */
@Component({
  selector: 'app-quiz-intro-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (content(); as q) {
      <div class="qi">
        <!-- Elevated white hero card -->
        <div class="qi-hero" [class.qi-hero--locked]="introState() === 'locked'">
          <div class="qi-hero-top">
            <span class="qi-tile" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </span>
            <span class="qi-eyebrow">Knowledge check</span>
            <h2 class="qi-title">{{ q.title }}</h2>
            <p class="qi-sub">Before you begin</p>
            @if (q.instructions) { <p class="qi-instructions">{{ q.instructions }}</p> }
          </div>

          <div class="qi-stats">
            <div class="qi-stat">
              <span class="qi-stat-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="12 2 15 8 22 9 17 14 18 21 12 18 6 21 7 14 2 9 9 8 12 2" /></svg>
              </span>
              <span class="qi-val">{{ q.pass_mark_percent }}%</span>
              <span class="qi-label">Passing score</span>
            </div>
            <div class="qi-stat">
              <span class="qi-stat-icon" aria-hidden="true">
                @if (attemptsStat().locked) {
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                } @else {
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
                }
              </span>
              <span class="qi-val">{{ attemptsStat().value }}</span>
              <span class="qi-label">{{ attemptsStat().label }}</span>
            </div>
            <div class="qi-stat">
              <span class="qi-stat-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              </span>
              <span class="qi-val">{{ q.time_limit_minutes ? q.time_limit_minutes + ' min' : 'None' }}</span>
              <span class="qi-label">Time limit</span>
            </div>
          </div>

          <!-- Attempt status strip (state-driven copy + severity) -->
          <div class="qi-status-wrap">
            @switch (introState()) {
              @case ('fresh') {
                <div class="qi-status qi-status--good">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>
                  <span>{{ statusText() }}</span>
                </div>
              }
              @case ('retry') {
                <div class="qi-status qi-status--warn">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                  <span>{{ statusText() }}</span>
                </div>
              }
              @case ('locked') {
                <div class="qi-status qi-status--bad">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                  <span>{{ statusText() }}</span>
                </div>
              }
              @case ('passed') {
                <div class="qi-status qi-status--good">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
                  <span>{{ statusText() }}</span>
                </div>
              }
            }
          </div>

          <!-- Attempt history rows (retry + locked), enriched from the history call -->
          @if (showHistory() && sortedAttempts().length) {
            <div class="qi-history">
              <div class="qi-history-h">{{ introState() === 'locked' ? 'Attempt history' : 'Past attempts' }}</div>
              <div class="qi-history-list">
                @for (a of sortedAttempts(); track a.id) {
                  <div class="qi-history-row">
                    <span class="qi-history-num">{{ a.attempt_number }}</span>
                    <span class="qi-history-body">
                      <span class="qi-history-label">Attempt {{ a.attempt_number }}</span>
                      <span class="qi-history-meta">{{ attemptMeta(a) }}</span>
                    </span>
                    @if (a.is_best) { <span class="qi-history-best">Best</span> }
                    <span
                      class="qi-history-score"
                      [class.qi-history-score--pass]="a.passed === true"
                      [class.qi-history-score--fail]="a.passed === false"
                      [class.qi-history-score--none]="a.passed === null || a.score_percent === null"
                    >{{ a.score_percent !== null ? a.score_percent + '%' : '—' }}</span>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Locked: permanent, admin-gated. No cooldown timer. -->
          @if (introState() === 'locked') {
            <div class="qi-locked-info">
              <span class="qi-locked-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
              </span>
              <div>
                <div class="qi-locked-title">No further attempts available</div>
                <div class="qi-locked-desc">Speak to your admin if you need this assessment re-opened. They can give you one more attempt.</div>
              </div>
            </div>
          }

          <!-- State-driven call-to-action -->
          <div class="qi-cta-wrap">
            @if (readOnly()) {
              <span class="qi-locked-cta" aria-disabled="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                Access ended — read-only
              </span>
              <a class="qi-back" routerLink="/courses">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
                Back to my courses
              </a>
            } @else {
            @switch (introState()) {
              @case ('fresh') {
                <a class="qi-start" [routerLink]="quizLink()">
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20" /></svg>
                  Start quiz
                </a>
              }
              @case ('retry') {
                @if (waitLabel(); as at) {
                  <!-- OP160 (user 4a): during a cooldown the retake waits, and says until when. -->
                  <span class="qi-locked-cta" aria-disabled="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                    Retake available from {{ at }}
                  </span>
                } @else {
                  <a class="qi-start" [routerLink]="quizLink()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
                    Retake quiz
                  </a>
                }
              }
              @case ('locked') {
                <span class="qi-locked-cta" aria-disabled="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                  No attempts remaining
                </span>
                <a class="qi-back" routerLink="/courses">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
                  Back to my courses
                </a>
              }
              @case ('passed') {
                <a class="qi-start" routerLink="/courses">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
                  Back to my courses
                </a>
                @if (canRetake() && waitLabel(); as at) {
                  <span class="qi-locked-cta" aria-disabled="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                    Retake available from {{ at }}
                  </span>
                } @else if (canRetake()) {
                  <a class="qi-start qi-start--secondary" [routerLink]="quizLink()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
                    Retake to improve score
                  </a>
                }
              }
            }
            }
          </div>
        </div>

        <!-- Rules & guidelines panel (built from live QuizMeta fields) -->
        <div class="qi-rules">
          <div class="qi-rules-h">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" /></svg>
            Rules and guidelines
          </div>
          <ul class="qi-rules-list">
            @for (rule of rules(); track rule) {
              <li class="qi-rule">
                <span class="qi-rule-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
                <span>{{ rule }}</span>
              </li>
            }
          </ul>
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }
      .qi { max-width: 620px; margin: 0 auto; padding: var(--space-6) var(--space-4); display: flex; flex-direction: column; gap: var(--space-4); }

      /* Elevated white hero card */
      .qi-hero { background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); border-radius: 14px; overflow: hidden; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
      .qi-hero-top { padding: 28px 28px 22px; text-align: center; background: linear-gradient(180deg, #ecfdf5 0%, var(--card-bg, #fff) 100%); border-bottom: 1px solid var(--border, #ece5d8); }

      /* Emerald knowledge-check tile (emerald is a fixed success colour, not brand) */
      .qi-tile { width: 68px; height: 68px; margin: 0 auto 14px; border-radius: 16px; background: linear-gradient(135deg, #10b981 0%, #047857 100%); display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 8px 20px rgba(16, 185, 129, 0.28); }
      .qi-tile svg { width: 32px; height: 32px; color: #fff; }

      .qi-eyebrow { display: block; font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--brand, #ea580c); }
      .qi-title { font-size: 1.375rem; font-weight: 800; color: var(--text, #0f172a); letter-spacing: -0.01em; margin: 6px 0 4px; }
      .qi-sub { font-size: 0.95rem; font-weight: 600; color: var(--text-muted, #64748b); }
      .qi-instructions { margin-top: 10px; font-size: 0.9rem; color: var(--text-muted, #64748b); line-height: 1.6; }

      /* Per-stat tiles with icons */
      .qi-stats { padding: 20px 22px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
      .qi-stat { background: var(--surface-alt, #f1f5f9); border: 1px solid var(--border, #ece5d8); border-radius: 10px; padding: 14px 8px; display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }
      .qi-stat-icon { width: 28px; height: 28px; border-radius: 8px; background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); color: var(--text-muted, #64748b); display: flex; align-items: center; justify-content: center; }
      .qi-stat-icon svg { width: 14px; height: 14px; }
      .qi-val { font-size: 1.15rem; font-weight: 800; color: var(--text, #0f172a); line-height: 1; }
      .qi-label { font-size: 0.64rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-soft, #94a3b8); }

      /* Attempt status strip (severity by state; status colours are literal, not brand) */
      .qi-status-wrap { padding: 0 22px 18px; }
      .qi-status { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border-radius: 9px; font-size: 0.8125rem; font-weight: 600; line-height: 1.45; }
      .qi-status svg { width: 16px; height: 16px; flex-shrink: 0; }
      .qi-status--good { background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; }
      .qi-status--warn { background: #fef3c7; border: 1px solid #f59e0b; color: #78350f; }
      .qi-status--bad { background: #fee2e2; border: 1px solid #dc2626; color: #7f1d1d; }

      /* Attempt history list (retry + locked) */
      .qi-history { padding: 0 22px 18px; text-align: left; }
      .qi-history-h { font-size: 0.62rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted, #64748b); margin-bottom: 8px; }
      .qi-history-list { background: var(--surface-alt, #f1f5f9); border: 1px solid var(--border, #ece5d8); border-radius: 9px; padding: 2px 12px; }
      .qi-history-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; font-size: 0.78rem; }
      .qi-history-row + .qi-history-row { border-top: 1px solid var(--border-light, #f5f0e4); }
      .qi-history-num { width: 26px; height: 26px; border-radius: 50%; background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); color: var(--text-muted, #64748b); font-size: 0.68rem; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .qi-history-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .qi-history-label { font-weight: 700; color: var(--text, #0f172a); }
      .qi-history-meta { font-size: 0.66rem; color: var(--text-muted, #64748b); font-weight: 600; margin-top: 1px; }
      .qi-history-best { font-size: 0.56rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand, #ea580c); background: var(--brand-bg, #fff1da); padding: 2px 6px; border-radius: 4px; flex-shrink: 0; }
      .qi-history-score { font-weight: 800; font-variant-numeric: tabular-nums; padding: 3px 8px; border-radius: 6px; flex-shrink: 0; }
      .qi-history-score--pass { background: #d1fae5; color: #047857; }
      .qi-history-score--fail { background: #fee2e2; color: #b91c1c; }
      .qi-history-score--none { background: var(--surface-alt, #f1f5f9); color: var(--text-soft, #94a3b8); }

      /* Locked info box (permanent, admin-gated) */
      .qi-locked-info { margin: 0 22px 18px; display: flex; align-items: flex-start; gap: 12px; padding: 14px 16px; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; text-align: left; }
      .qi-locked-ico { width: 32px; height: 32px; border-radius: 9px; background: #e2e8f0; color: #475569; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .qi-locked-ico svg { width: 16px; height: 16px; }
      .qi-locked-title { font-size: 0.875rem; font-weight: 800; color: var(--text, #0f172a); margin-bottom: 3px; }
      .qi-locked-desc { font-size: 0.75rem; color: var(--text-muted, #64748b); line-height: 1.55; }

      /* CTA area (stacks for split passed / locked states) */
      .qi-cta-wrap { padding: 18px 22px 24px; display: flex; flex-direction: column; gap: 10px; }
      .qi-start { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 14px 24px; background: var(--brand, #ea580c); color: #fff; font-weight: 700; font-size: 1rem; border-radius: 12px; box-shadow: var(--shadow-brand); }
      .qi-start svg { width: 17px; height: 17px; }
      .qi-start--secondary { background: transparent; color: var(--brand, #ea580c); border: 1.5px solid var(--brand, #ea580c); box-shadow: none; }

      /* Locked disabled CTA + back link */
      .qi-locked-cta { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 14px 24px; background: var(--surface-alt, #f1f5f9); color: var(--text-soft, #94a3b8); border: 1px solid var(--border, #ece5d8); font-weight: 700; font-size: 1rem; border-radius: 12px; cursor: not-allowed; }
      .qi-locked-cta svg { width: 17px; height: 17px; }
      .qi-back { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 11px; font-size: 0.875rem; font-weight: 700; color: var(--text-muted, #64748b); }
      .qi-back svg { width: 14px; height: 14px; }
      .qi-back:hover { color: var(--text, #0f172a); }

      /* Rules & guidelines panel */
      .qi-rules { background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); border-radius: 14px; padding: 20px 22px 22px; box-shadow: var(--shadow-sm); text-align: left; }
      .qi-rules-h { display: flex; align-items: center; gap: 8px; font-size: 0.95rem; font-weight: 800; color: var(--text, #0f172a); margin-bottom: 14px; }
      .qi-rules-h svg { width: 15px; height: 15px; color: var(--text-muted, #64748b); flex-shrink: 0; }
      .qi-rules-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 11px; }
      .qi-rule { display: flex; align-items: flex-start; gap: 11px; font-size: 0.875rem; color: var(--text, #0f172a); line-height: 1.55; }
      .qi-rule-ico { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 50%; background: #ecfdf5; color: #047857; display: flex; align-items: center; justify-content: center; margin-top: 1px; }
      .qi-rule-ico svg { width: 11px; height: 11px; }

      @media (max-width: 520px) {
        .qi-stats { grid-template-columns: repeat(2, 1fr); }
      }
    `,
  ],
})
export class QuizIntroViewerComponent {
  private readonly api = inject(LearnerApiClient);

  readonly content = input.required<QuizMeta>();
  readonly enrolmentId = input.required<string>();
  readonly lessonId = input.required<string>();
  /** Enrolment access ended (cancelled/expired) → quiz start disabled, read-only. */
  readonly readOnly = input(false);
  /** Whether the owning lesson is marked complete (backend truth). Quiz lessons
   *  complete automatically on a passing attempt (completion_method 'quiz_pass');
   *  this drives the "lesson complete" confirmation on the passed intro. */
  readonly completed = input(false);

  /** Attempt-history enrichment. `null` = not-yet-loaded / unavailable → QuizMeta-only view. */
  private readonly historyItems = signal<AttemptHistoryItem[]>([]);
  private readonly summary = signal<AttemptHistorySummary | null>(null);

  /** OP160 (user 4a): the clock for the cooldown; the Retake button returns by itself when it ends. */
  private readonly now = signal(Date.now());
  /** "27 Nov, 9:45 pm" while a cooldown runs, else null. */
  protected readonly waitLabel = computed<string | null>(() => {
    const at = this.content().retry_at;
    return at && new Date(at).getTime() > this.now() ? dates.formatDayMonthTime(at) : null;
  });

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    // Fetch history whenever the quiz id changes; degrade silently to the
    // QuizMeta-only view on empty/error so every state still renders structurally.
    effect(() => {
      const quizId = this.content().id;
      if (!quizId) return;
      void this.loadHistory(quizId);
    });
  }

  private async loadHistory(quizId: string): Promise<void> {
    try {
      const res = await this.api.getAttemptHistory(quizId);
      // Guard against a stale response after the input swapped to another quiz.
      if (this.content().id !== quizId) return;
      this.historyItems.set(res.data ?? []);
      this.summary.set(res.summary ?? null);
    } catch {
      this.historyItems.set([]);
      this.summary.set(null);
    }
  }

  /** Derived intro state (order matters: fresh → passed → locked → retry). */
  protected readonly introState = computed<IntroState>(() => {
    const q = this.content();
    if (q.attempts_used === 0) return 'fresh';
    if (this.hasPassed()) return 'passed';
    if (q.max_attempts != null && q.attempts_used >= q.max_attempts) return 'locked';
    return 'retry';
  });

  /**
   * Best-score-counts pass detection. A quiz is passed once ANY attempt meets the
   * pass mark — NOT merely the most recent one. `last_attempt_passed` reflects only
   * the latest attempt, so a 100% early attempt followed by a lower retake would
   * wrongly read as "did not pass" and, once attempts are exhausted, fall through to
   * the `locked` "did not meet threshold" banner. Prefer the summary's authoritative
   * `passed_count`, then the last-attempt flag, then any passed history row, then the
   * best score vs the pass mark.
   */
  protected readonly hasPassed = computed<boolean>(() => {
    const q = this.content();
    const s = this.summary();
    if (s && s.passed_count > 0) return true;
    if (q.last_attempt_passed === true) return true;
    if (this.historyItems().some((a) => a.passed === true)) return true;
    const best = this.bestScore();
    return best != null && best >= q.pass_mark_percent;
  });

  protected readonly quizLink = computed(() => [
    '/courses',
    this.enrolmentId(),
    'lessons',
    this.lessonId(),
    'quiz',
  ]);

  /** Retakes left. Prefer the authoritative summary; fall back to QuizMeta math. */
  protected readonly attemptsRemaining = computed<number | null>(() => {
    const s = this.summary();
    if (s && s.attempts_remaining != null) return s.attempts_remaining;
    const q = this.content();
    return q.max_attempts == null ? null : Math.max(0, q.max_attempts - q.attempts_used);
  });

  /** Best score across attempts (summary first, then the flagged best row). */
  protected readonly bestScore = computed<number | null>(() => {
    const s = this.summary();
    if (s && s.best_score_percent != null) return s.best_score_percent;
    return this.bestAttempt()?.score_percent ?? null;
  });

  /**
   * Whether to offer the optional "Retake to improve score" action on the PASSED
   * state. This is gated purely on attempts remaining (unlimited or > 0) — NOT on
   * `summary.can_retake`, which flips to `false` once the learner has passed (that
   * flag signals a *required* retake for progression, not an improve-retake). The
   * L10d mockup shows "N retakes remaining … Retake to improve" for a passed quiz
   * that still has attempts, so a passed learner with attempts left must see the CTA.
   */
  protected readonly canRetake = computed<boolean>(() => {
    // OP160 (user 1a): only when the quiz allows retakes after passing.
    if (!this.content().allow_retake_after_pass) return false;
    const rem = this.attemptsRemaining();
    return rem == null || rem > 0;
  });

  protected readonly sortedAttempts = computed<AttemptHistoryItem[]>(() =>
    [...this.historyItems()].sort((a, b) => a.attempt_number - b.attempt_number),
  );

  protected readonly showHistory = computed(
    () =>
      this.introState() === 'retry' ||
      this.introState() === 'locked' ||
      this.introState() === 'passed',
  );

  /** Most recent attempt (highest number) — drives the retry status copy. */
  private readonly lastAttempt = computed<AttemptHistoryItem | null>(() => {
    const items = this.historyItems();
    if (!items.length) return null;
    return items.reduce((a, b) => (b.attempt_number > a.attempt_number ? b : a));
  });

  /** Best attempt row — drives the passed status copy (date/score). */
  private readonly bestAttempt = computed<AttemptHistoryItem | null>(() => {
    const items = this.historyItems();
    return items.find((a) => a.is_best) ?? items.find((a) => a.passed === true) ?? null;
  });

  /** Dynamic middle stat tile: fresh → total; retry/passed → remaining; locked → 0 (padlock). */
  protected readonly attemptsStat = computed<{ label: string; value: string; locked: boolean }>(() => {
    const q = this.content();
    switch (this.introState()) {
      case 'fresh':
        return { label: 'Attempts', value: q.max_attempts == null ? '∞' : String(q.max_attempts), locked: false };
      case 'locked':
        return { label: 'Attempts left', value: '0', locked: true };
      case 'passed':
        // OP160: no retakes after a pass, so "attempts left" would mislead; show what was used.
        if (!q.allow_retake_after_pass) return { label: 'Attempts used', value: String(q.attempts_used), locked: false };
        return { label: 'Attempts left', value: this.attemptsRemaining() == null ? '∞' : String(this.attemptsRemaining()), locked: false };
      default: {
        const rem = this.attemptsRemaining();
        return { label: 'Attempts left', value: rem == null ? '∞' : String(rem), locked: false };
      }
    }
  });

  /** State-driven attempt-status strip copy. */
  protected readonly statusText = computed<string>(() => {
    const q = this.content();
    switch (this.introState()) {
      case 'fresh': {
        const n = q.max_attempts;
        return n == null
          ? 'You have not attempted yet. Your best score counts.'
          : `You have not attempted yet. Your best score across ${n} attempt${n === 1 ? '' : 's'} counts.`;
      }
      case 'retry': {
        const last = this.lastAttempt();
        const rem = this.attemptsRemaining();
        const remPart =
          rem == null ? 'Unlimited attempts remaining.' : `${rem} attempt${rem === 1 ? '' : 's'} remaining.`;
        const head =
          last && last.score_percent != null
            ? `Attempt ${last.attempt_number} scored ${last.score_percent}% on ${this.formatDate(last.submitted_at)} and did not pass.`
            : `Attempt ${q.attempts_used} did not pass.`;
        const wait = this.waitLabel() ? ` You can try again from ${this.waitLabel()}.` : '';
        return `${head} ${remPart} Best score counts.${wait}`;
      }
      case 'locked': {
        const best = this.bestScore();
        const max = q.max_attempts ?? q.attempts_used;
        // OP154: "All 1 attempts used" read wrong.
        const used = max === 1 ? 'Your only attempt is used.' : `All ${max} attempts used.`;
        return best != null
          ? `${used} Your best score of ${best}% did not meet the ${q.pass_mark_percent}% passing threshold.`
          : `${used} You did not meet the ${q.pass_mark_percent}% passing threshold.`;
      }
      case 'passed': {
        const best = this.bestAttempt();
        const score = this.bestScore();
        const rem = this.attemptsRemaining();
        const head =
          best && best.submitted_at && score != null
            ? `You passed on ${this.formatDate(best.submitted_at)} with ${score}%.`
            : score != null
              ? `You passed with ${score}%.`
              : 'You passed this assessment.';
        // OP160: with retakes after passing off, a pass completes the quiz; no retake count to show.
        const tail = !q.allow_retake_after_pass
          ? ''
          : rem == null
            ? 'Unlimited retakes remaining if you want to improve your best score.'
            : rem > 0
              ? `${rem} retake${rem === 1 ? '' : 's'} remaining if you want to improve your best score.`
              : 'No retakes remaining.';
        // Passing auto-completes the lesson (completion_method 'quiz_pass'); confirm
        // it when the backend has recorded completion.
        const done = this.completed() ? ' This lesson is complete.' : '';
        if (tail && this.canRetake() && this.waitLabel()) return `${head} ${tail} You can retake from ${this.waitLabel()}.${done}`;
        return `${head}${tail ? ' ' + tail : ''}${done}`;
      }
    }
  });

  /** History row sub-line: "30 Jun 2025 · 14m 22s" (duration omitted when 0/unknown). */
  protected attemptMeta(item: AttemptHistoryItem): string {
    const date = this.formatDate(item.submitted_at ?? item.started_at);
    const dur = item.time_spent_seconds > 0 ? this.formatDuration(item.time_spent_seconds) : '';
    return dur ? `${date} · ${dur}` : date;
  }

  private formatDate(iso: string | null): string {
    return dates.formatDate(iso); // LF44
  }

  private formatDuration(seconds: number): string {
    const total = Math.round(seconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  }

  /**
   * OP160: one line per quiz setting, built only from the real values, so whatever the admin sets,
   * the learner reads it before starting (user 2026-11-27). No invented rules.
   */
  protected readonly rules = computed<string[]>(() => {
    const q = this.content();
    const lines: string[] = [];
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

    // Size and pass mark.
    const size = q.question_count != null && q.total_points != null
      ? `${plural(q.question_count, 'question')}, ${plural(q.total_points, 'point')}. `
      : '';
    lines.push(`${size}You need ${q.pass_mark_percent}% to pass.`);

    // Attempts.
    lines.push(
      q.max_attempts == null
        ? 'Unlimited attempts. Your best score counts.'
        : q.max_attempts === 1
          ? 'You have 1 attempt, so make it count.'
          : `You have ${q.max_attempts} attempts. Your best score counts.`,
    );

    // After passing.
    lines.push(q.allow_retake_after_pass
      ? 'Once you pass, you can retake the quiz to improve your score.'
      : 'Once you pass, the quiz is complete.');

    // Wait between attempts.
    if (q.cooldown_hours) lines.push(`Wait ${plural(q.cooldown_hours, 'hour')} between attempts.`);

    // Time limit.
    if (q.time_limit_minutes) {
      lines.push(`${q.time_limit_minutes}-minute timer. It keeps running if you leave the page, and at 0:00 your answers are submitted as they are.`);
    }

    // Questions per screen.
    lines.push(q.questions_per_screen === 'all'
      ? 'All questions are on one page, with one Submit.'
      : 'One question at a time. You can go back and change your answers before you submit.');

    // Shuffling.
    if (q.randomise_question_order && q.randomise_option_order) lines.push('Questions and answer options are shuffled on each attempt.');
    else if (q.randomise_question_order) lines.push('Questions are shuffled on each attempt.');
    else if (q.randomise_option_order) lines.push('Answer options are shuffled on each attempt.');

    // Part marks.
    if (q.has_partial_credit) lines.push('Some questions give part marks for partly right answers.');

    // Correct answers and explanations.
    const show = q.show_correct_answers ?? 'always';
    lines.push(show === 'always'
      ? 'After you submit, you will see the correct answers.'
      : show === 'only_after_pass'
        ? 'You will see the correct answers once you pass.'
        : 'Correct answers are not shown.');
    if (q.show_explanations && show !== 'never') lines.push('Explanations are shown with the correct answers.');

    lines.push('Your answers save as you go. Once you submit, the attempt is locked.');
    return lines;
  });
}

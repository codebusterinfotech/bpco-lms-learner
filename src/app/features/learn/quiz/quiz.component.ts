// src/app/features/learn/quiz/quiz.component.ts
import { reviewRows } from './quiz-review';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { CurriculumTreeComponent } from '../course/curriculum-tree.component';
import { LearnerApiClient } from '../data/learner-api.client';
import { CelebrationSparklesComponent } from '../shared/components/celebration-sparkles.component';
import type {
  AttemptCore,
  AttemptResult,
  CourseDetailResponse,
  ModuleNode,
  QuestionForAttempt,
  QuestionOption,
  SubmitResponse,
} from '../models/learner.models';
import { ScoreRingComponent } from '../shared/components/score-ring.component';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { formatDurationMinutes } from '../tokens/content-types';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import * as dates from '../../../shared/format/dates';

type Phase = 'loading' | 'active' | 'submitting' | 'result' | 'error';

/**
 * Quiz runtime (L10–L12 / M10–M12). Starts an attempt, runs the active question
 * flow (single / multiple / true-false, mark-for-review, navigator, countdown
 * timer with auto-submit on expiry), a submit confirmation, then the scored
 * result (score ring + per-question right/wrong review + retake). Reuses the
 * lesson shell (desktop pane + main, mobile immersive).
 */
@Component({
  selector: 'app-quiz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MetaLinePipe, NgTemplateOutlet, RouterLink, SkeletonComponent, ScoreRingComponent, CurriculumTreeComponent, CelebrationSparklesComponent],
  templateUrl: './quiz.component.html',
  styleUrl: './quiz.component.scss',
})
export class QuizComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(MessageService);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly enrolmentId = computed(() => this.params().get('enrolmentId') ?? '');
  protected readonly lessonId = computed(() => this.params().get('lessonId') ?? '');

  protected readonly phase = signal<Phase>('loading');
  protected readonly course = signal<CourseDetailResponse | null>(null);
  protected readonly attempt = signal<AttemptCore | null>(null);
  protected readonly questions = signal<QuestionForAttempt[]>([]);
  protected readonly answers = signal<Record<string, string[]>>({});
  protected readonly flagged = signal<Set<string>>(new Set());
  protected readonly currentIndex = signal(0);
  protected readonly result = signal<SubmitResponse | null>(null);
  /** LF13: the "Review answers" list; correct answers only when the quiz sends them. */
  protected readonly review = computed(() => reviewRows(this.result()?.results ?? []));
  protected readonly answersShown = computed(() => (this.result()?.results ?? []).some((r) => !!r.correct_option_ids));
  protected readonly quizTitle = signal('Quiz');
  protected readonly quizMaxAttempts = signal<number | null>(null); // null = unlimited / unknown

  protected readonly navigatorOpen = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly expiredOpen = signal(false); // time-expired interstitial (P1)
  // 'See results' CTA inside the expired interstitial — focus it when it opens (M4LR-496).
  private readonly expiredCta = viewChild<ElementRef<HTMLButtonElement>>('expiredCta');
  protected readonly retakeConfirmOpen = signal(false); // re-attempt confirm (P4)
  protected readonly bestScorePercent = signal<number | null>(null); // from attempt history (P2)
  protected readonly isMobile = signal(false);

  // ---- timer ----------------------------------------------------------------
  protected readonly timeLeft = signal<number | null>(null); // seconds; null = untimed
  private timer: ReturnType<typeof setInterval> | null = null;

  // ---- derived --------------------------------------------------------------
  protected readonly modules = computed<ModuleNode[]>(() => this.course()?.modules ?? []);
  protected readonly courseTitle = computed(() => this.course()?.course.title ?? '');
  protected readonly progressPercent = computed(() => this.course()?.enrolment.progress_percent ?? 0);
  protected readonly totalLessons = computed(() => this.modules().reduce((n, m) => n + m.lessons.length, 0));
  protected readonly completedLessons = computed(() =>
    this.modules().reduce((n, m) => n + m.lessons.filter((l) => l.status === 'completed').length, 0),
  );
  protected readonly courseDurationLabel = computed(() =>
    formatDurationMinutes(this.course()?.course.duration_estimate_minutes ?? 0),
  );

  protected readonly total = computed(() => this.questions().length);

  // OP154: "1 question", "2 questions".
  protected questionsLabel(n: number): string {
    return `${n} question${n === 1 ? '' : 's'}`;
  }

  /** OP154: what a retake changes in the order, from the quiz's shuffle settings (there is no question bank). */
  protected orderNote(): string {
    const a = this.attempt();
    if (!a) return 'They may come in a new order.';
    const q = !!a.randomise_question_order;
    const o = !!a.randomise_option_order;
    if (q && o) return 'The questions and their answer choices come in a new order.';
    if (q) return 'The questions come in a new order.';
    if (o) return 'The answer choices come in a new order.';
    return 'They come in the same order.';
  }
  protected readonly current = computed(() => this.questions()[this.currentIndex()] ?? null);
  /** LF14: the quiz's "Questions per screen" is "All": every question on one page with one Submit. */
  protected readonly allOnOne = signal(false);
  protected readonly isLast = computed(() => this.allOnOne() || this.currentIndex() >= this.total() - 1);
  protected readonly answeredCount = computed(() => {
    const a = this.answers();
    return this.questions().filter((q) => (a[q.id]?.length ?? 0) > 0).length;
  });
  protected readonly unansweredCount = computed(() => this.total() - this.answeredCount());
  protected readonly flaggedCount = computed(() => this.flagged().size);
  // Retakes left after this attempt is submitted (null = unlimited / not known yet).
  protected readonly attemptsRemaining = computed(() => {
    const max = this.quizMaxAttempts();
    const n = this.attempt()?.attempt_number;
    return max == null || n == null ? null : Math.max(0, max - n);
  });
  // Two-tier timer thresholds (P3): amber WARN <=2min, red CRITICAL <=30s.
  protected readonly timerCritical = computed(() => {
    const t = this.timeLeft();
    return t != null && t <= 30;
  });
  protected readonly timerWarn = computed(() => {
    const t = this.timeLeft();
    return t != null && t <= 120;
  });
  protected readonly showTimerBanner = computed(() => {
    const t = this.timeLeft();
    return t != null && t > 0 && t <= 120;
  });
  protected readonly minutesLeft = computed(() => {
    const t = this.timeLeft();
    return t == null ? 0 : Math.ceil(t / 60);
  });

  // Next attempt after a retake, and how many are left once it starts (P4).
  protected readonly nextAttemptNumber = computed(() => (this.attempt()?.attempt_number ?? 0) + 1);
  protected readonly attemptsLeftAfter = computed(() => {
    const r = this.result()?.retry_info.attempts_remaining;
    return r == null ? null : Math.max(0, r - 1);
  });

  // Result head meta (P2): "Attempt N of M · Passed/Not passed on DATE · Best score Z%".
  protected readonly resultHeadMeta = computed(() => {
    const r = this.result();
    if (!r) return '';
    const n = this.attempt()?.attempt_number;
    const m = this.quizMaxAttempts();
    const parts: string[] = [];
    if (n != null) parts.push(m != null ? `Attempt ${n} of ${m}` : `Attempt ${n}`);
    const date = this.shortDate(r.attempt.submitted_at);
    parts.push(`${r.attempt.passed ? 'Passed' : 'Not passed'}${date ? ' on ' + date : ''}`);
    const best = this.bestScorePercent();
    if (best != null) parts.push(`Best score ${Math.round(best)}%`);
    return parts.join(' · ');
  });
  // Pass mark of the just-submitted attempt, and the best score to preserve on retake (P4).
  protected readonly resultPassMark = computed(() => this.result()?.attempt.pass_mark_percent ?? null);
  protected readonly priorBestPercent = computed(
    () => this.bestScorePercent() ?? this.result()?.attempt.score_percent ?? null,
  );
  protected readonly retryAttemptsRemaining = computed(() => this.result()?.retry_info.attempts_remaining ?? null);
  /** OP160 (user 4a): "27 Nov, 9:45 pm", when the next attempt can start after a cooldown. */
  protected readonly retryAtLabel = computed(() => {
    const at = this.result()?.retry_info.retry_at;
    return at ? dates.formatDayMonthTime(at) : '';
  });

  // ---- result stats ---------------------------------------------------------
  /**
   * Whether a question was answered correctly. `is_correct` is only sent when the
   * quiz reveals answers (show_correct_answers); when it's withheld the live API
   * still returns points_earned/points_possible, so derive right/wrong from those
   * — otherwise every answered question reads as "incorrect" even when the score
   * says otherwise (a real 33% attempt was showing "0 correct / 3 incorrect").
   */
  protected isCorrect(r: AttemptResult): boolean {
    if (typeof r.is_correct === 'boolean') return r.is_correct;
    return r.points_possible > 0 && r.points_earned >= r.points_possible;
  }
  protected readonly correctCount = computed(() => this.result()?.results.filter((r) => this.isCorrect(r)).length ?? 0);
  protected readonly incorrectCount = computed(
    () => this.result()?.results.filter((r) => !this.isCorrect(r) && r.selected_option_ids.length > 0).length ?? 0,
  );
  protected readonly skippedCount = computed(
    () => this.result()?.results.filter((r) => r.selected_option_ids.length === 0).length ?? 0,
  );
  /** The learner already cleared this quiz on an earlier attempt (best score meets
   *  the pass mark). A lower retake must not then claim the course is incomplete —
   *  the best passing score still stands and the lesson stays complete. */
  protected readonly alreadyPassed = computed(() => {
    const best = this.bestScorePercent();
    const mark = this.result()?.attempt.pass_mark_percent;
    return best != null && mark != null && best >= mark;
  });

  /** Failed, no retries left (not merely a cooldown) and not already-passed: the
   *  assessment is closed for good (L12d / M12d). */
  protected readonly resultLocked = computed(() => {
    const r = this.result();
    if (!r || r.attempt.passed || this.alreadyPassed()) return false;
    return !r.retry_info.can_retry && r.retry_info.reason !== 'cooldown_active';
  });
  /** Ring shows the BEST attempt once the assessment is locked (M4LR-391) — the
   *  just-submitted attempt may be lower than an earlier best; else the last score. */
  protected readonly ringScorePercent = computed(() => {
    const r = this.result();
    if (!r) return 0;
    return this.resultLocked() ? Math.round(this.bestScorePercent() ?? r.attempt.score_percent) : r.attempt.score_percent;
  });
  protected readonly ringSublabel = computed(() => {
    const r = this.result();
    if (!r) return '';
    if (r.attempt.passed) return 'Passed';
    return this.resultLocked() ? 'Best score' : 'Not passed';
  });
  /** Result banner headline/sub — distinct "assessment closed" wording when locked (L12d). */
  protected readonly bannerTitle = computed(() => {
    const r = this.result();
    if (!r) return '';
    if (r.attempt.passed) return 'You passed!';
    return this.resultLocked() ? 'You did not pass the assessment' : 'You did not pass this attempt';
  });
  protected readonly bannerSub = computed(() => {
    const r = this.result();
    if (!r) return '';
    if (r.attempt.passed) return 'Great work — this lesson is now complete.';
    if (this.resultLocked()) return 'All attempts have been used. Speak to your admin if you need this assessment re-opened.';
    return `You need ${r.attempt.pass_mark_percent}% to pass. Your best score across all attempts is what counts.`;
  });

  // Exit-quiz confirmation (M4LR-261): guard against accidentally leaving mid-attempt.
  protected readonly exitConfirmOpen = signal(false);
  protected requestExit(): void {
    if (this.phase() === 'active' || this.phase() === 'submitting') this.exitConfirmOpen.set(true);
    else void this.router.navigate(['/courses', this.enrolmentId()]);
  }
  protected cancelExit(): void { this.exitConfirmOpen.set(false); }
  protected confirmExit(): void {
    this.exitConfirmOpen.set(false);
    void this.router.navigate(['/courses', this.enrolmentId()]);
  }

  constructor() {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(max-width: 767px)');
      this.isMobile.set(mq.matches);
      mq.addEventListener('change', (e) => this.isMobile.set(e.matches));
    }
    effect(() => {
      const eid = this.enrolmentId();
      const lid = this.lessonId();
      if (eid && lid) void this.init(eid, lid);
    });
    // Move focus to the 'See results' CTA when the time-expired overlay opens (M4LR-496).
    effect(() => {
      if (!this.expiredOpen()) return;
      this.expiredCta()?.nativeElement.focus();
    });
    this.destroyRef.onDestroy(() => this.clearTimer());
  }

  private async init(eid: string, lid: string): Promise<void> {
    this.phase.set('loading');
    try {
      const [course, lesson] = await Promise.all([this.api.getCourse(eid), this.api.getLesson(eid, lid)]);
      this.course.set(course);
      if (lesson.locked || !('quiz' in lesson.content)) {
        this.phase.set('error');
        return;
      }
      this.quizTitle.set(lesson.content.quiz.title);
      this.quizMaxAttempts.set(lesson.content.quiz.max_attempts);
      this.allOnOne.set(lesson.content.quiz.questions_per_screen === 'all');
      await this.startFresh(lesson.content.quiz.id);
    } catch (err) {
      await this.handleStartError(err);
    }
  }

  private async startFresh(quizId: string): Promise<void> {
    const res = await this.api.startAttempt(quizId);
    this.attempt.set(res.attempt);
    this.questions.set(res.questions);
    this.answers.set({});
    this.flagged.set(new Set());
    this.currentIndex.set(0);
    this.result.set(null);
    this.expiredOpen.set(false);
    this.retakeConfirmOpen.set(false);
    this.bestScorePercent.set(null);
    this.startTimer(res.attempt);
    this.phase.set('active');
  }

  /**
   * Recover from a failed startAttempt. A 409 `already_in_progress` (with the
   * open attempt id in the error details) resumes that attempt in place (spec §4
   * Resume); otherwise map the machine code to a recovery action. Anything
   * unrecognised falls back to the generic error state.
   */
  private async handleStartError(err: unknown): Promise<void> {
    const e = err as HttpErrorResponse;
    // Error envelope is flat: { statusCode, code, message, details?, requestId }.
    const code = e?.error?.code as string | undefined;
    const details = e?.error?.details as { attempt_id?: string } | undefined;

    if (e?.status === 409 && code === 'already_in_progress' && details?.attempt_id) {
      try {
        await this.resumeAttempt(details.attempt_id);
        return;
      } catch {
        // Couldn't hydrate the open attempt — fall through to the generic error.
      }
    }

    switch (code) {
      case 'max_attempts_exceeded':
        this.toast.add({ severity: 'error', summary: 'You have no attempts remaining for this quiz.', life: 5000 });
        // Keep the closed-assessment result if we have one; otherwise return to the
        // lesson intro, which renders its own locked state.
        if (this.result()) this.phase.set('result');
        else void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', this.lessonId()]);
        return;
      case 'cooldown_active': {
        // OP160 (user 4a): say when the next attempt can start, then back to the lesson intro.
        const at = (e?.error?.details as { retry_at?: string } | undefined)?.retry_at;
        const when = at ? dates.formatDayMonthTime(at) : '';
        this.toast.add({ severity: 'info', summary: when ? `You can try again from ${when}.` : 'You can try again after the wait.', life: 6000 });
        void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', this.lessonId()]);
        return;
      }
      case 'already_passed':
        // OP160: the quiz does not offer retakes after a pass; the lesson intro shows the result.
        this.toast.add({ severity: 'info', summary: 'You have already passed this quiz.', life: 5000 });
        void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', this.lessonId()]);
        return;
      case 'enrolment_not_active':
      case 'lesson_locked':
        this.leaveClosedQuiz(code);
        return;
      default:
        this.phase.set('error');
    }
  }

  /**
   * The course is no longer active, or the lesson is locked: say so and leave the quiz. Used when
   * a quiz starts and (OP179, user 2026-12-03 a) when it is submitted, so both say the same.
   */
  private leaveClosedQuiz(code: 'enrolment_not_active' | 'lesson_locked'): void {
    if (code === 'enrolment_not_active') {
      this.toast.add({ severity: 'error', summary: 'This course is no longer active. Contact your admin.', life: 5000 });
      void this.router.navigate(['/courses']);
      return;
    }
    this.toast.add({ severity: 'error', summary: 'This lesson is locked.', life: 5000 });
    // The lesson route refetches and renders the locked viewer.
    void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', this.lessonId()]);
  }

  /** Rehydrate the runtime from an existing in-progress attempt (spec §4 Resume). */
  private async resumeAttempt(attemptId: string): Promise<void> {
    const res = await this.api.getAttempt(attemptId);
    if (!('questions' in res) || res.attempt.status !== 'in_progress') {
      this.phase.set('error');
      return;
    }
    this.attempt.set(res.attempt);
    this.questions.set(res.questions);
    this.answers.set(
      Object.fromEntries(res.questions.map((q) => [q.id, q.current_answer?.selected_option_ids ?? []])),
    );
    this.flagged.set(new Set(res.flagged_question_ids ?? []));
    this.currentIndex.set(0);
    this.result.set(null);
    this.expiredOpen.set(false);
    this.retakeConfirmOpen.set(false);
    this.bestScorePercent.set(null);
    this.startTimer(res.attempt);
    this.phase.set('active');
  }

  // ---- timer ----------------------------------------------------------------
  private startTimer(attempt: AttemptCore): void {
    this.clearTimer();
    if (!attempt.time_limit_expires_at) { this.timeLeft.set(null); return; }
    const expires = new Date(attempt.time_limit_expires_at).getTime();
    const tick = () => {
      const left = Math.max(0, Math.round((expires - Date.now()) / 1000));
      this.timeLeft.set(left);
      if (left <= 0) this.onTimeExpired();
    };
    tick();
    this.timer = setInterval(tick, 1000);
  }
  private clearTimer(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  /** Timer hit zero: gate the result behind an expired interstitial, then auto-submit (P1). */
  private onTimeExpired(): void {
    if (this.expiredOpen()) return;
    this.clearTimer();
    this.expiredOpen.set(true);
    void this.submit(true);
  }
  protected dismissExpired(): void {
    this.expiredOpen.set(false);
  }
  protected clock(s: number | null): string {
    if (s == null) return '';
    const m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2, '0')}`;
  }
  /** "30 Jun" style short date; empty string when unavailable. */
  protected shortDate(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  // ---- answering ------------------------------------------------------------
  protected isSelected(qid: string, oid: string): boolean {
    return this.answers()[qid]?.includes(oid) ?? false;
  }
  protected select(q: QuestionForAttempt, oid: string): void {
    this.answers.update((map) => {
      const next = { ...map };
      if (q.question_type === 'multiple_choice') {
        const cur = new Set(next[q.id] ?? []);
        cur.has(oid) ? cur.delete(oid) : cur.add(oid);
        next[q.id] = [...cur];
      } else {
        next[q.id] = [oid];
      }
      return next;
    });
    this.persist(q.id);
  }
  private persist(qid: string): void {
    const a = this.attempt();
    if (!a) return;
    void this.api
      .saveAnswers(a.id, { answers: [{ question_id: qid, selected_option_ids: this.answers()[qid] ?? [] }] })
      .catch((err) => {
        // A server-side time-limit breach (409 time_limit_exceeded) means the attempt
        // has already expired — gate the result behind the expired interstitial instead
        // of silently dropping the save. Other errors stay swallowed (best-effort persist).
        if (err?.status === 409 && err?.error?.code === 'time_limit_exceeded') this.onTimeExpired();
      });
  }

  protected isFlagged(qid: string): boolean {
    return this.flagged().has(qid);
  }
  protected toggleFlag(qid: string): void {
    const flag = !this.flagged().has(qid);
    this.flagged.update((s) => { const n = new Set(s); flag ? n.add(qid) : n.delete(qid); return n; });
    const a = this.attempt();
    if (a) void this.api.toggleFlag(a.id, { question_id: qid, flagged: flag }).catch(() => {});
  }

  // ---- navigation -----------------------------------------------------------
  protected go(delta: number): void {
    this.currentIndex.update((i) => Math.max(0, Math.min(this.total() - 1, i + delta)));
  }
  protected jump(i: number): void {
    this.currentIndex.set(Math.max(0, Math.min(this.total() - 1, i)));
    this.navigatorOpen.set(false);
  }
  protected navStatus(i: number): 'current' | 'answered' | 'flagged' | 'empty' {
    const q = this.questions()[i];
    if (i === this.currentIndex()) return 'current';
    if (q && this.flagged().has(q.id)) return 'flagged';
    if (q && (this.answers()[q.id]?.length ?? 0) > 0) return 'answered';
    return 'empty';
  }
  protected navStatusLabel(i: number): string {
    switch (this.navStatus(i)) {
      case 'current': return 'Current';
      case 'answered': return 'Answered';
      case 'flagged': return 'Flagged';
      default: return 'Not seen';
    }
  }

  // ---- submit ---------------------------------------------------------------
  protected openConfirm(): void { this.confirmOpen.set(true); }
  protected closeConfirm(): void { this.confirmOpen.set(false); }

  protected async submit(timedOut = false): Promise<void> {
    const a = this.attempt();
    if (!a || this.phase() === 'submitting') return;
    this.confirmOpen.set(false);
    this.clearTimer();
    this.phase.set('submitting');
    try {
      const res = await this.api.submitAttempt(a.id, `submit-${a.id}`);
      this.result.set(res);
      this.phase.set('result');
      // Pull attempt history for the best-score + pass-date head meta (P2). Degrades
      // silently to "Attempt N" if the endpoint is unavailable.
      void this.api
        .getAttemptHistory(a.quiz_id)
        .then((h) => this.bestScorePercent.set(h.summary.best_score_percent))
        .catch(() => {});
      // A pass completes this lesson — refresh the curriculum sidebar so it shows
      // the quiz checkmark + updated progress without waiting for navigation.
      if (res.quiz_completion?.lesson_completed) {
        void this.api.getCourse(this.enrolmentId()).then((c) => this.course.set(c)).catch(() => {});
      }
    } catch (err) {
      // OP179: the lesson locked or the course ended while the quiz was open; trying again cannot work.
      const code = (err as HttpErrorResponse)?.error?.code as string | undefined;
      if (code === 'enrolment_not_active' || code === 'lesson_locked') {
        this.leaveClosedQuiz(code);
        return;
      }
      // OP152: never fail quietly. Answers are saved as they are picked, so trying again is safe.
      this.toast.add({ severity: 'error', summary: "We couldn't submit your quiz. Your answers are saved. Please try again.", life: 6000 });
      this.phase.set(timedOut ? 'result' : 'active');
    }
  }

  // Retake is gated behind a non-destructive confirm modal (P4) that reassures the
  // learner their best score is preserved before the timer resets.
  protected openRetakeConfirm(): void {
    if (!(this.result()?.retry_info.can_retry ?? false)) return;
    this.retakeConfirmOpen.set(true);
  }
  protected closeRetakeConfirm(): void {
    this.retakeConfirmOpen.set(false);
  }

  /** OP95: Escape does what tapping the backdrop does, on whichever overlay is open (top one first). */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.retakeConfirmOpen()) this.closeRetakeConfirm();
    else if (this.exitConfirmOpen()) this.cancelExit();
    else if (this.confirmOpen()) this.closeConfirm();
    else if (this.navigatorOpen()) this.navigatorOpen.set(false);
  }
  protected async confirmRetake(): Promise<void> {
    this.retakeConfirmOpen.set(false);
    await this.retake();
  }

  protected async retake(): Promise<void> {
    const q = this.result();
    const quizId = this.attempt()?.quiz_id;
    if (!quizId || !(q?.retry_info.can_retry ?? false)) return;
    this.phase.set('loading');
    try {
      await this.startFresh(quizId);
    } catch (err) {
      await this.handleStartError(err);
    }
  }

  protected goToNext(): void {
    const nextId = this.result()?.quiz_completion.next_lesson_id;
    if (this.result()?.quiz_completion.course_completed) {
      void this.router.navigate(['/courses', this.enrolmentId(), 'complete']);
    } else if (nextId) {
      void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', nextId]);
    } else {
      void this.router.navigate(['/courses', this.enrolmentId()]);
    }
  }

  protected typeLabel(t: string): string {
    return t === 'multiple_choice' ? 'Select all that apply' : t === 'true_false' ? 'True or false' : 'Single select';
  }
  protected optionLetter(i: number): string {
    return String.fromCharCode(65 + i);
  }
  /** Single circular option marker: T/F for true-false, else A/B/C/D. */
  protected optionMarker(q: QuestionForAttempt, opt: QuestionOption, i: number): string {
    if (q.question_type === 'true_false') {
      return opt.option_text.trim().charAt(0).toUpperCase() || this.optionLetter(i);
    }
    return this.optionLetter(i);
  }
}

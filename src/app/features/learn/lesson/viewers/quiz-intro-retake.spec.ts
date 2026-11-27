// OP160 step 5 (user 1a): after a pass, a retake is offered only when the quiz allows retakes after passing.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LearnerApiClient } from '../../data/learner-api.client';
import { QuizIntroViewerComponent } from './quiz-intro-viewer.component';

async function render(allow: boolean, opts: { passed?: boolean; retryAt?: string | null; max?: number | null } = {}) {
  const passed = opts.passed ?? true;
  const score = passed ? 100 : 20;
  const api = {
    getAttemptHistory: vi.fn().mockResolvedValue({
      data: [{ id: 'a1', attempt_number: 1, status: 'submitted', started_at: '2026-11-27T10:00:00Z', submitted_at: '2026-11-27T10:05:00Z', time_spent_seconds: 300, score_percent: score, passed, is_best: true }],
      summary: { best_score_percent: score, best_attempt_id: 'a1', passed_count: passed ? 1 : 0, total_attempts: 1, attempts_remaining: null, can_retake: allow, retake_blocked_reason: allow ? null : 'passed' },
    }),
  };
  TestBed.configureTestingModule({ imports: [QuizIntroViewerComponent], providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }] });
  const fixture = TestBed.createComponent(QuizIntroViewerComponent);
  fixture.componentRef.setInput('content', {
    id: 'z1', title: 'Quiz', instructions: null, pass_mark_percent: 70, max_attempts: opts.max ?? null, cooldown_hours: null,
    time_limit_minutes: null, questions_per_screen: 'one', attempts_used: 1, last_attempt_passed: passed, allow_retake_after_pass: allow,
    retry_at: opts.retryAt ?? null,
  });
  fixture.componentRef.setInput('enrolmentId', 'e1');
  fixture.componentRef.setInput('lessonId', 'l1');
  fixture.componentRef.setInput('completed', true);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

describe('Quiz intro after a pass (OP160 step 5)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('I-01 retakes off: no retake button, no retake count, attempts used shown', async () => {
    const text = await render(false);
    expect(text).toContain('You passed on');
    expect(text).not.toContain('Retake to improve score');
    expect(text).not.toContain('retakes remaining');
    expect(text).toContain('Attempts used');
  });

  it('I-02 retakes on: the retake button and the retake count are shown', async () => {
    const text = await render(true);
    expect(text).toContain('Retake to improve score');
    expect(text).toContain('Unlimited retakes remaining');
  });

  // OP160 step 6 (user 4a): during a cooldown the retake waits and says from when.
  it('I-03 failed, cooldown running: no Retake link, "Retake available from" with the time', async () => {
    const soon = new Date(Date.now() + 3600_000).toISOString();
    const text = await render(false, { passed: false, retryAt: soon });
    expect(text).toContain('Retake available from');
    expect(text).toContain('You can try again from');
    expect(text).not.toMatch(/Retake quiz/);
  });

  it('I-04 failed, cooldown over: the Retake link is back', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const text = await render(false, { passed: false, retryAt: past });
    expect(text).toContain('Retake quiz');
    expect(text).not.toContain('Retake available from');
  });

  it('I-05 passed with retakes on, cooldown running: the retake waits too', async () => {
    const soon = new Date(Date.now() + 3600_000).toISOString();
    const text = await render(true, { retryAt: soon });
    expect(text).toContain('Retake available from');
    expect(text).not.toContain('Retake to improve score');
  });

  it('I-06 OP154 a quiz with one attempt, used and failed, says "Your only attempt is used" (not "All 1 attempts")', async () => {
    const text = await render(false, { passed: false, max: 1 });
    expect(text).toContain('Your only attempt is used.');
    expect(text).not.toContain('All 1 attempts');
  });
});

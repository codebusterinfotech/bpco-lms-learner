// OP160 step 5 (user 1a): after a pass, a retake is offered only when the quiz allows retakes after passing.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LearnerApiClient } from '../../data/learner-api.client';
import { QuizIntroViewerComponent } from './quiz-intro-viewer.component';

async function render(allow: boolean) {
  const api = {
    getAttemptHistory: vi.fn().mockResolvedValue({
      data: [{ id: 'a1', attempt_number: 1, status: 'submitted', started_at: '2026-11-27T10:00:00Z', submitted_at: '2026-11-27T10:05:00Z', time_spent_seconds: 300, score_percent: 100, passed: true, is_best: true }],
      summary: { best_score_percent: 100, best_attempt_id: 'a1', passed_count: 1, total_attempts: 1, attempts_remaining: null, can_retake: allow, retake_blocked_reason: allow ? null : 'passed' },
    }),
  };
  TestBed.configureTestingModule({ imports: [QuizIntroViewerComponent], providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }] });
  const fixture = TestBed.createComponent(QuizIntroViewerComponent);
  fixture.componentRef.setInput('content', {
    id: 'z1', title: 'Quiz', instructions: null, pass_mark_percent: 70, max_attempts: null, cooldown_hours: null,
    time_limit_minutes: null, questions_per_screen: 'one', attempts_used: 1, last_attempt_passed: true, allow_retake_after_pass: allow,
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
});

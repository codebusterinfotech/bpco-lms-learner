// OP160 step 5: the result after a pass says what is true: "Quiz complete" when the quiz offers no
// retakes after a pass (never "All attempts used" with attempts left); a refused start explains itself.
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';
import { LearnerApiClient } from '../data/learner-api.client';
import { QuizComponent } from './quiz.component';

async function render(start: () => Promise<unknown>, retry: { can_retry: boolean; reason: string; attempts_remaining: number | null }) {
  const api = {
    getCourse: vi.fn().mockResolvedValue({ enrolment: { id: 'e1' }, course: { id: 'c1', title: 'C' }, modules: [] }),
    getLesson: vi.fn().mockResolvedValue({
      locked: false, lesson: { id: 'l1', title: 'Quiz' },
      content: { quiz: { id: 'z1', title: 'Quiz', max_attempts: null, questions_per_screen: 'all' } },
    }),
    startAttempt: vi.fn().mockImplementation(start),
    submitAttempt: vi.fn().mockResolvedValue({
      attempt: { id: 'a1', status: 'submitted', started_at: '2026-11-27T10:00:00Z', submitted_at: '2026-11-27T10:05:00Z', score_percent: 100, passed: true, earned_points: 1, total_points: 1, pass_mark_percent: 70, time_spent_seconds: 60 },
      results: [{ question_id: 'q1', question_text: 'Question 1', question_type: 'single_choice', options: [], selected_option_ids: ['o1'], points_earned: 1, points_possible: 1 }],
      quiz_completion: { lesson_completed: true, course_completed: false, next_lesson_id: null },
      retry_info: { retry_at: null, ...retry },
    }),
    getAttemptHistory: vi.fn().mockResolvedValue({ data: [], summary: { best_score_percent: 100 } }),
  };
  TestBed.configureTestingModule({
    imports: [QuizComponent],
    providers: [
      provideRouter([]), MessageService, { provide: LearnerApiClient, useValue: api },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ enrolmentId: 'e1', lessonId: 'l1' })), snapshot: { paramMap: convertToParamMap({ enrolmentId: 'e1', lessonId: 'l1' }) } } },
    ],
  });
  const fixture = TestBed.createComponent(QuizComponent);
  const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
  const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  fixture.detectChanges();
  for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 15)); fixture.detectChanges(); }
  const cmp = fixture.componentInstance as unknown as { submit(): Promise<void> };
  const text = async () => { for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 15)); fixture.detectChanges(); } return (fixture.nativeElement as HTMLElement).textContent ?? ''; };
  return { cmp, text, toast, nav };
}

const started = async () => ({
  attempt: { id: 'a1', quiz_id: 'z1', attempt_number: 1, status: 'in_progress', started_at: new Date().toISOString(), time_limit_expires_at: null },
  questions: [{ id: 'q1', question_text: 'Question 1', question_type: 'single_choice', points: 1, options: [{ id: 'o1', option_text: 'Yes' }] }],
});

describe('Quiz result after a pass (OP160 step 5)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('R-01 no retakes after a pass: "Quiz complete", never "All attempts used"', async () => {
    const { cmp, text } = await render(started, { can_retry: false, reason: 'passed', attempts_remaining: null });
    await cmp.submit();
    const t = await text();
    expect(t).toContain('Quiz complete');
    expect(t).not.toContain('All attempts used');
  });

  it('R-02 every attempt used after a pass still says so', async () => {
    const { cmp, text } = await render(started, { can_retry: false, reason: 'max_attempts_reached', attempts_remaining: 0 });
    await cmp.submit();
    expect(await text()).toContain('All attempts used');
  });

  it('R-04 OP160 step 6 failed during a cooldown: "Available from" the time, never "All attempts used"', async () => {
    const { cmp, text } = await render(started, { can_retry: false, reason: 'cooldown_active', attempts_remaining: null });
    // This learner failed: make the submit reply say so, with the time the wait ends.
    const api = TestBed.inject(LearnerApiClient) as unknown as { submitAttempt: { mockResolvedValueOnce(v: unknown): void }; getAttemptHistory: { mockResolvedValue(v: unknown): void } };
    api.getAttemptHistory.mockResolvedValue({ data: [], summary: { best_score_percent: 0 } });
    api.submitAttempt.mockResolvedValueOnce({
      attempt: { id: 'a1', status: 'submitted', started_at: '2026-11-27T10:00:00Z', submitted_at: '2026-11-27T10:05:00Z', score_percent: 0, passed: false, earned_points: 0, total_points: 1, pass_mark_percent: 70, time_spent_seconds: 60 },
      results: [{ question_id: 'q1', question_text: 'Question 1', question_type: 'single_choice', options: [], selected_option_ids: [], points_earned: 0, points_possible: 1 }],
      quiz_completion: { lesson_completed: false, course_completed: false, next_lesson_id: null },
      retry_info: { can_retry: false, reason: 'cooldown_active', retry_at: '2026-11-27T16:15:00Z', attempts_remaining: null },
    });
    await cmp.submit();
    const t = await text();
    expect(t).toContain('Available from');
    expect(t).not.toContain('All attempts used');
  });

  it('R-05 OP160 step 6 opening the quiz during a cooldown: when they can try again, and back to the lesson', async () => {
    const refused = () => Promise.reject(new HttpErrorResponse({ status: 409, error: { code: 'cooldown_active', details: { retry_at: '2026-11-27T16:15:00Z' } } }));
    const { toast, nav } = await render(refused, { can_retry: false, reason: 'cooldown_active', attempts_remaining: null });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ summary: expect.stringMatching(/^You can try again from 27 Nov/) }));
    expect(nav).toHaveBeenCalledWith(['/courses', 'e1', 'lessons', 'l1']);
  });

  it('R-03 opening a passed quiz that offers no retakes: a plain message and back to the lesson', async () => {
    const refused = () => Promise.reject(new HttpErrorResponse({ status: 409, error: { code: 'already_passed' } }));
    const { toast, nav } = await render(refused, { can_retry: false, reason: 'passed', attempts_remaining: null });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ summary: 'You have already passed this quiz.' }));
    expect(nav).toHaveBeenCalledWith(['/courses', 'e1', 'lessons', 'l1']);
  });

  it('R-05 OP154 the retake dialog promises the same questions (no "shared bank"), names the real order and the missing time limit', async () => {
    const begin = (shuffle: boolean) => async () => {
      const r = await started();
      return { ...r, attempt: { ...r.attempt, time_limit_minutes: null, randomise_question_order: shuffle, randomise_option_order: false } };
    };
    for (const [shuffle, order] of [[false, 'They come in the same order.'], [true, 'The questions come in a new order.']] as const) {
      const { cmp, text } = await render(begin(shuffle), { can_retry: true, reason: 'eligible', attempts_remaining: 2 });
      await cmp.submit();
      (cmp as unknown as { openRetakeConfirm(): void }).openRetakeConfirm();
      const t = await text();
      expect(t).toContain('same questions as last time');
      expect(t).toContain(order);
      expect(t).toContain('no time limit');
      expect(t).not.toContain('shared bank');
      expect(t).not.toContain('timer resets');
      TestBed.resetTestingModule();
    }
  });
});

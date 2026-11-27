// OP160 step 8 (user 2026-11-27): the Rules and guidelines box has one line per quiz setting, built
// from the real values, so the learner knows every rule the admin set.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LearnerApiClient } from '../../data/learner-api.client';
import { QuizIntroViewerComponent } from './quiz-intro-viewer.component';

async function rulesFor(quiz: Record<string, unknown>) {
  const api = { getAttemptHistory: vi.fn().mockResolvedValue({ data: [], summary: null }) };
  TestBed.configureTestingModule({ imports: [QuizIntroViewerComponent], providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }] });
  const fixture = TestBed.createComponent(QuizIntroViewerComponent);
  fixture.componentRef.setInput('content', {
    id: 'z1', title: 'Quiz', instructions: null, attempts_used: 0, last_attempt_passed: null, retry_at: null, ...quiz,
  });
  fixture.componentRef.setInput('enrolmentId', 'e1');
  fixture.componentRef.setInput('lessonId', 'l1');
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return [...el.querySelectorAll('.qi-rule')].map((r) => r.textContent?.trim());
}

describe('Quiz Rules and guidelines (OP160 step 8)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('G-01 a plain quiz: one line per setting, from the real values', async () => {
    expect(await rulesFor({
      pass_mark_percent: 70, max_attempts: null, cooldown_hours: null, time_limit_minutes: null, questions_per_screen: 'one',
      allow_retake_after_pass: false, show_correct_answers: 'always', show_explanations: true,
      randomise_question_order: false, randomise_option_order: false, question_count: 5, total_points: 5, has_partial_credit: false,
    })).toEqual([
      '5 questions, 5 points. You need 70% to pass.',
      'Unlimited attempts. Your best score counts.',
      'Once you pass, the quiz is complete.',
      'One question at a time. You can go back and change your answers before you submit.',
      'After you submit, you will see the correct answers.',
      'Explanations are shown with the correct answers.',
      'Your answers save as you go. Once you submit, the attempt is locked.',
    ]);
  });

  it('G-02 every option set: limits, wait, timer, one page, shuffling, part marks, answers hidden', async () => {
    expect(await rulesFor({
      pass_mark_percent: 80, max_attempts: 3, cooldown_hours: 2, time_limit_minutes: 20, questions_per_screen: 'all',
      allow_retake_after_pass: true, show_correct_answers: 'never', show_explanations: true,
      randomise_question_order: true, randomise_option_order: true, question_count: 1, total_points: 3, has_partial_credit: true,
    })).toEqual([
      '1 question, 3 points. You need 80% to pass.',
      'You have 3 attempts. Your best score counts.',
      'Once you pass, you can retake the quiz to improve your score.',
      'Wait 2 hours between attempts.',
      '20-minute timer. It keeps running if you leave the page, and at 0:00 your answers are submitted as they are.',
      'All questions are on one page, with one Submit.',
      'Questions and answer options are shuffled on each attempt.',
      'Some questions give part marks for partly right answers.',
      'Correct answers are not shown.',
      'Your answers save as you go. Once you submit, the attempt is locked.',
    ]);
  });
});

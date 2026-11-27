// OP152: a submit the server refuses must tell the learner, not quietly go back to the questions.
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';
import { LearnerApiClient } from '../data/learner-api.client';
import { QuizComponent } from './quiz.component';

async function render(submitError: HttpErrorResponse) {
  const api = {
    getCourse: vi.fn().mockResolvedValue({ enrolment: { id: 'e1' }, course: { id: 'c1', title: 'C' }, modules: [] }),
    getLesson: vi.fn().mockResolvedValue({
      locked: false,
      lesson: { id: 'l1', title: 'Quiz' },
      content: { quiz: { id: 'z1', title: 'Quiz', max_attempts: null, questions_per_screen: 'all' } },
    }),
    startAttempt: vi.fn().mockResolvedValue({
      attempt: { id: 'a1', quiz_id: 'z1', attempt_number: 1, status: 'in_progress', started_at: new Date().toISOString(), time_limit_expires_at: null },
      questions: [{ id: 'q1', question_text: 'Question 1', question_type: 'single_choice', points: 1, options: [{ id: 'o1', option_text: 'Yes' }] }],
    }),
    submitAttempt: vi.fn().mockRejectedValue(submitError),
  };
  TestBed.configureTestingModule({
    imports: [QuizComponent],
    providers: [
      provideRouter([]),
      MessageService,
      { provide: LearnerApiClient, useValue: api },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ enrolmentId: 'e1', lessonId: 'l1' })), snapshot: { paramMap: convertToParamMap({ enrolmentId: 'e1', lessonId: 'l1' }) } } },
    ],
  });
  const fixture = TestBed.createComponent(QuizComponent);
  const toast = TestBed.inject(MessageService);
  const add = vi.spyOn(toast, 'add');
  fixture.detectChanges();
  for (let i = 0; i < 10 && !(fixture.nativeElement as HTMLElement).textContent?.includes('Question 1'); i++) {
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
  }
  const cmp = fixture.componentInstance as unknown as { submit(): Promise<void>; phase(): string };
  return { cmp, add };
}

describe('Quiz submit failure (OP152)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('S-01 a server error on submit shows a message and keeps the answers on screen', async () => {
    const { cmp, add } = await render(new HttpErrorResponse({ status: 500 }));
    await cmp.submit();
    expect(cmp.phase()).toBe('active');
    expect(add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'error',
      summary: "We couldn't submit your quiz. Your answers are saved. Please try again.",
    }));
  });
});

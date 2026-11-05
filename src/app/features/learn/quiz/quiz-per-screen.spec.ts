// LF14 (user 4a): "Questions per screen: All" shows every question on one page with one Submit;
// "One" keeps one question at a time with Prev / Next.
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MessageService } from 'primeng/api';
import { LearnerApiClient } from '../data/learner-api.client';
import { QuizComponent } from './quiz.component';

const question = (n: number) => ({
  id: `q${n}`, question_text: `Question ${n}`, question_type: 'single_choice', points: 1,
  options: [{ id: `q${n}a`, option_text: 'Yes' }, { id: `q${n}b`, option_text: 'No' }],
});

async function render(perScreen: 'one' | 'all') {
  const api = {
    getCourse: vi.fn().mockResolvedValue({ enrolment: { id: 'e1' }, course: { id: 'c1', title: 'C' }, modules: [] }),
    getLesson: vi.fn().mockResolvedValue({
      locked: false,
      lesson: { id: 'l1', title: 'Quiz' },
      content: { quiz: { id: 'z1', title: 'Quiz', max_attempts: null, questions_per_screen: perScreen } },
    }),
    startAttempt: vi.fn().mockResolvedValue({
      attempt: { id: 'a1', status: 'in_progress', started_at: new Date().toISOString(), expires_at: null, time_limit_minutes: null },
      questions: [question(1), question(2), question(3)],
    }),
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
  fixture.detectChanges();
  for (let i = 0; i < 10 && !(fixture.nativeElement as HTMLElement).textContent?.includes('Question 1'); i++) {
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
  }
  const el = fixture.nativeElement as HTMLElement;
  const cards = [...new Set([...el.querySelectorAll('.q-text')].map((n) => n.textContent?.trim()))];
  return { text: el.textContent ?? '', cards };
}

describe('Quiz questions per screen (LF14)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('P-01 "All": every question is on the page, with Submit and no Next', async () => {
    const { text, cards } = await render('all');
    expect(cards).toEqual(['Question 1', 'Question 2', 'Question 3']);
    expect(text).toContain('Submit');
    expect(text).not.toContain('Next ›');
  });

  it('P-02 "One": only the first question, with Next', async () => {
    const { text, cards } = await render('one');
    expect(cards).toEqual(['Question 1']);
    expect(text).toContain('Next');
  });
});

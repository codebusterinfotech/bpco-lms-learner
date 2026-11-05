// LF13: the learner's "Review answers" list follows what the quiz allows.
import { AttemptResult } from '../models/learner.models';
import { reviewRows } from './quiz-review';

const row = (o: Partial<AttemptResult>): AttemptResult => ({
  question_id: 'q', question_text: 'Which are fire classes?', question_type: 'multiple_choice',
  selected_option_ids: [], points_earned: 0, points_possible: 3,
  options: [{ id: 'a', option_text: 'Class A' }, { id: 'b', option_text: 'Class B' }, { id: 'x', option_text: 'Class X' }],
  ...o,
});

describe('reviewRows (LF13)', () => {
  it('R-01 shows the learner answer, the correct answer and the explanation when the quiz allows them', () => {
    const [r] = reviewRows([row({ selected_option_ids: ['a', 'x'], correct_option_ids: ['a', 'b'], explanation: 'A and B are real.', points_earned: 1 })]);
    expect(r).toMatchObject({ number: 1, yours: 'Class A, Class X', correct: 'Class A, Class B', explanation: 'A and B are real.', points: '1 of 3 points', state: 'partial' });
  });

  it('R-02 hides the correct answer and explanation when the quiz does not send them', () => {
    const [r] = reviewRows([row({ selected_option_ids: ['x'], options: [{ id: 'x', option_text: 'Class X' }] })]);
    expect(r).toMatchObject({ yours: 'Class X', correct: null, explanation: null, state: 'wrong' });
  });

  it('R-03 marks unanswered and fully right questions, with partial points shown as decimals', () => {
    const [skipped, right, half] = reviewRows([
      row({}),
      row({ selected_option_ids: ['a', 'b'], points_earned: 3 }),
      row({ selected_option_ids: ['a'], points_earned: 1.5 }),
    ]);
    expect(skipped).toMatchObject({ yours: 'Not answered', state: 'skipped' });
    expect(right.state).toBe('right');
    expect(half.points).toBe('1.5 of 3 points');
  });
});

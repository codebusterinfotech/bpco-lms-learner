// src/app/features/learn/quiz/quiz-review.ts
import { AttemptResult } from '../models/learner.models';

/** One line of the learner's "Review answers" list (LF13). */
export interface ReviewRow {
  number: number;
  question: string;
  yours: string;
  /** Null when the quiz hides correct answers. */
  correct: string | null;
  /** Null when the quiz hides explanations or the question has none. */
  explanation: string | null;
  points: string;
  state: 'right' | 'partial' | 'wrong' | 'skipped';
}

const texts = (r: AttemptResult, ids: string[]) =>
  ids.map((id) => r.options?.find((o) => o.id === id)?.option_text).filter((t): t is string => !!t).join(', ');

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

/**
 * LF13: what the learner sees per question after a quiz. Correct answers and explanations only
 * appear when the API sends them, which follows the quiz's "Show correct answers" and
 * "Show explanations" settings.
 */
export function reviewRows(results: AttemptResult[]): ReviewRow[] {
  return results.map((r, i) => {
    const answered = r.selected_option_ids.length > 0;
    const full = r.points_possible > 0 && r.points_earned >= r.points_possible;
    const state: ReviewRow['state'] = !answered ? 'skipped' : full ? 'right' : r.points_earned > 0 ? 'partial' : 'wrong';
    return {
      number: i + 1,
      question: r.question_text,
      yours: answered ? texts(r, r.selected_option_ids) || 'Answered' : 'Not answered',
      correct: r.correct_option_ids ? texts(r, r.correct_option_ids) : null,
      explanation: r.explanation ? r.explanation : null,
      points: `${pts(r.points_earned)} of ${pts(r.points_possible)} ${r.points_possible === 1 ? 'point' : 'points'}`,
      state,
    };
  });
}

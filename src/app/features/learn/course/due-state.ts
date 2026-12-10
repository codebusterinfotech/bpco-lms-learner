// src/app/features/learn/course/due-state.ts
//
// OP225 (user 2026-12-10, a): a completed course keeps its due date and says how it went, instead
// of counting down. On time = completed at or before the due date (the Dashboard on-time rule).
// Desktop: "Completed on time" / "Completed late" under the date. Phone tile: "On time" / "Late".

export interface CompletedDue {
  /** Desktop line under the due date. */
  sub: string;
  /** Phone tile's big text. */
  value: string;
  /** Green when on time, plain when late (the course is done, so never red). */
  tone: 'met' | 'plain';
}

/** The due tile of a completed course, or null when it does not apply (not completed, no due date). */
export function completedDue(e: { status: string; due_date: string | null; completed_at?: string | null }): CompletedDue | null {
  if (e.status !== 'completed' || !e.due_date || !e.completed_at) return null;
  const onTime = new Date(e.completed_at).getTime() <= new Date(e.due_date).getTime();
  return onTime
    ? { sub: 'Completed on time', value: 'On time', tone: 'met' }
    : { sub: 'Completed late', value: 'Late', tone: 'plain' };
}

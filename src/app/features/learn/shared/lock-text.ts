// src/app/features/learn/shared/lock-text.ts
//
// OP207 (DEC-218 Q10): the lock line on the desktop module cards and on Up next (desktop and the
// phone info sheet) follows the real reason the server sends (lock_reason, unlock_at) instead of
// a fixed sentence. Wording agreed with the user 2026-12-06; the date words match the phone list.
import * as dates from '../../../shared/format/dates';
import type { LessonNode, ModuleNode } from '../models/learner.models';

/** The agreed line for a lesson or module that waits for earlier lessons. */
export const ORDER_LOCK_TEXT = 'Complete the earlier lessons to unlock';

type LockInfo = Pick<LessonNode, 'lock_reason' | 'unlock_at'>;

/** One lesson's lock line: "Unlocks 5 Dec 2026", the order sentence, "Access ended" or "Locked". */
export function lessonLockText(l: LockInfo, accessEnded = false): string {
  if (accessEnded || l.lock_reason === 'access_ended') return 'Access ended'; // SEC69
  switch (l.lock_reason) {
    case 'unlocks_on_date':
    case 'prev_lesson_and_date':
      return l.unlock_at ? `Unlocks ${dates.formatDate(l.unlock_at)}` : 'Locked';
    case 'prev_lesson_incomplete':
    case 'prev_module_incomplete':
      return ORDER_LOCK_TEXT;
    default:
      return 'Locked';
  }
}

/** A locked module card: the earliest date of its lessons ("Unlocks 5 Dec"), else the order sentence. */
export function moduleLockText(m: ModuleNode, accessEnded = false): string {
  if (accessEnded) return 'Access ended'; // SEC69
  let earliest: string | null = null;
  for (const l of m.lessons) {
    if (l.unlock_at && (earliest === null || l.unlock_at < earliest)) earliest = l.unlock_at;
  }
  return earliest ? `Unlocks ${dates.formatDayMonth(earliest)}` : ORDER_LOCK_TEXT;
}

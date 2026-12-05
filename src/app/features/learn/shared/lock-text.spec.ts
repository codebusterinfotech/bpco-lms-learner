// OP207 (DEC-218 Q10): the lock line on the desktop module cards and on Up next (desktop and the
// phone info sheet) follows the real reason. Wording agreed with the user 2026-12-06.
import { lessonLockText, moduleLockText } from './lock-text';
import type { LessonNode, ModuleNode } from '../models/learner.models';

const lesson = (lock_reason: LessonNode['lock_reason'], unlock_at: string | null = null): Pick<LessonNode, 'locked' | 'lock_reason' | 'unlock_at'> =>
  ({ locked: lock_reason !== null, lock_reason, unlock_at });
const mod = (...lessons: Pick<LessonNode, 'locked' | 'lock_reason' | 'unlock_at'>[]) => ({ lessons }) as unknown as ModuleNode;

describe('lock text (OP207)', () => {
  // Dates show in the browser's own zone, so the expected text is built the same way.
  const at = '2026-12-05T06:30:00.000Z';
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at));
  const dayShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(at));

  it('LT-01 a date lock gives the date', () => {
    expect(lessonLockText(lesson('unlocks_on_date', at))).toBe(`Unlocks ${day}`);
    expect(lessonLockText(lesson('prev_lesson_and_date', at))).toBe(`Unlocks ${day}`);
  });

  it('LT-02 an order lock gives the agreed sentence', () => {
    expect(lessonLockText(lesson('prev_lesson_incomplete'))).toBe('Complete the earlier lessons to unlock');
    expect(lessonLockText(lesson('prev_module_incomplete'))).toBe('Complete the earlier lessons to unlock');
  });

  it('LT-03 access ended wins, anything else says Locked', () => {
    expect(lessonLockText(lesson('access_ended'))).toBe('Access ended');
    expect(lessonLockText(lesson('unlocks_on_date', at), true)).toBe('Access ended');
    expect(lessonLockText(lesson('unlocks_on_date', null))).toBe('Locked');
    expect(lessonLockText(lesson('something_new' as LessonNode['lock_reason']))).toBe('Locked');
  });

  it('LT-04 a module card shows the earliest date of its lessons, else the order sentence', () => {
    expect(moduleLockText(mod(lesson('unlocks_on_date', '2026-12-12T18:30:00.000Z'), lesson('unlocks_on_date', at)))).toBe(`Unlocks ${dayShort}`);
    expect(moduleLockText(mod(lesson('prev_lesson_incomplete'), lesson('prev_lesson_incomplete')))).toBe('Complete the earlier lessons to unlock');
    expect(moduleLockText(mod(lesson('prev_lesson_incomplete')), true)).toBe('Access ended');
  });
});

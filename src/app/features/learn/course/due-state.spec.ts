// OP225 (user 2026-12-10, a): a completed course keeps its due date and says how it went.
import { completedDue } from './due-state';

describe('OP225 completed course due tile', () => {
  const due = '2026-12-20T18:29:59Z';

  it('completed at or before the due date: on time (desktop "Completed on time", phone "On time")', () => {
    expect(completedDue({ status: 'completed', due_date: due, completed_at: '2026-12-18T10:00:00Z' })).toEqual({
      sub: 'Completed on time', value: 'On time', tone: 'met',
    });
    expect(completedDue({ status: 'completed', due_date: due, completed_at: due })?.value).toBe('On time');
  });

  it('completed after the due date: late (desktop "Completed late", phone "Late")', () => {
    expect(completedDue({ status: 'completed', due_date: due, completed_at: '2026-12-22T10:00:00Z' })).toEqual({
      sub: 'Completed late', value: 'Late', tone: 'plain',
    });
  });

  it('not for an active course, a course with no due date, or an older API without completed_at', () => {
    expect(completedDue({ status: 'active', due_date: due, completed_at: null })).toBeNull();
    expect(completedDue({ status: 'completed', due_date: null, completed_at: '2026-12-18T10:00:00Z' })).toBeNull();
    expect(completedDue({ status: 'completed', due_date: due })).toBeNull(); // api and learner ship together
  });
});

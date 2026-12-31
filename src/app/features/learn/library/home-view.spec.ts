// LF49: learner Home "Your next step", header line and no repeated courses.
import type { LearnerHomeResponse } from '../models/learner.models';
import * as hv from './home-view';

const course = (id: string) => ({ id, title: `Course ${id}`, slug: id, cover_image_url: null, duration_estimate_minutes: 30, lesson_count: 8 });
const lesson = { id: 'l1', title: 'Fire exits', content_type: 'video' as const, module_title: 'Module 3' };
const due = (id: string, days: number, progress = 40) => ({
  enrolment_id: id, course: course(id), progress_percent: progress, due_date: '2026-11-20T00:00:00Z', days_until_due: days, is_overdue: days < 0,
});
const cont = (id: string, progress = 70) => ({
  enrolment_id: id, course: course(id), progress_percent: progress, current_lesson: { ...lesson, id: `l-${id}` }, due_date: null, last_accessed_at: '2026-11-12T10:00:00Z',
});
const ns = (id: string, due_date: string | null = null) => ({ enrolment_id: id, course: course(id), enrolled_at: '2026-11-12T10:00:00Z', due_date });
const home = (over: Partial<LearnerHomeResponse> = {}): LearnerHomeResponse => ({
  continue_learning: [], due_soon: [], recently_enrolled: [], not_started: [], completed: [], time_spent_seconds: 0, ...over,
});

describe('learner Home view (LF49)', () => {
  it('L3: the most overdue course comes first, with its resume lesson when it is in progress', () => {
    const h = home({ due_soon: [due('a', 5), due('b', -1), due('c', -3)], continue_learning: [cont('c'), cont('d')] });
    const n = hv.pickNextStep(h)!;
    expect(n).toMatchObject({ kind: 'overdue', enrolmentId: 'c', days: -3 });
    expect(hv.nextLink(n)).toEqual(['/courses', 'c', 'lessons', 'l-c']);
    expect(hv.nextEyebrow(n)).toBe('Your next step · overdue by 3 days');
    expect(hv.nextButton(n)).toBe('Resume');
  });

  it('nothing overdue: the nearest due one; a due course not in progress opens its course page', () => {
    const n = hv.pickNextStep(home({ due_soon: [due('a', 9), due('b', 1, 0)] }))!;
    expect(n).toMatchObject({ kind: 'due', enrolmentId: 'b' });
    expect(hv.nextLink(n)).toEqual(['/courses', 'b']);
    expect(hv.nextEyebrow(n)).toBe('Your next step · due tomorrow');
    expect(hv.nextButton(n)).toBe('Start course');
  });

  it('L4: nothing due: the course opened last; Finish from 90%', () => {
    const n = hv.pickNextStep(home({ continue_learning: [cont('x', 92), cont('y')] }))!;
    expect(n).toMatchObject({ kind: 'resume', enrolmentId: 'x' });
    expect(hv.nextButton(n)).toBe('Finish');
  });

  it('L5: only not-started courses: the newest one; an older API without not_started still works', () => {
    expect(hv.pickNextStep(home({ not_started: [ns('n1', '2026-11-27T00:00:00Z'), ns('n2')] }))).toMatchObject({ kind: 'new', enrolmentId: 'n1', dueDate: '2026-11-27T00:00:00Z' });
    const older = home({ not_started: undefined, recently_enrolled: [{ enrolment_id: 'r1', course: course('r1'), enrolled_at: '2026-11-01T00:00:00Z' }] });
    expect(hv.notStartedOf(older)).toEqual([{ enrolment_id: 'r1', course: course('r1'), enrolled_at: '2026-11-01T00:00:00Z', due_date: null }]);
    expect(hv.pickNextStep(older)?.enrolmentId).toBe('r1');
  });

  it('L6 / L2: nothing to do: no next step', () => {
    expect(hv.pickNextStep(home())).toBeNull();
    expect(hv.pickNextStep(null)).toBeNull();
  });

  it('header line, worst news first', () => {
    const c = { overdue: 0, dueWeek: 0, inProgress: 0, notStarted: 0, active: 0, completed: 0 };
    expect(hv.headerLine({ ...c, overdue: 1, dueWeek: 2 })).toEqual({ lead: '1 course is overdue.', rest: 'Start there.', tone: 'red' });
    expect(hv.headerLine({ ...c, overdue: 2 }).lead).toBe('2 courses are overdue.');
    expect(hv.headerLine({ ...c, dueWeek: 2 }).lead).toBe('2 courses are due this week.');
    expect(hv.headerLine({ ...c, notStarted: 2, active: 2 }).lead).toBe('You have 2 courses to start.');
    expect(hv.headerLine({ ...c, completed: 6 }).lead).toBe('All done. Nice work.');
    expect(hv.headerLine({ ...c, inProgress: 2, active: 2 }).lead).toBe("You're all caught up.");
  });

  it('lists leave out a course already shown higher up', () => {
    expect(hv.without([due('a', 1), due('b', 2)], 'a', null).map((d) => d.enrolment_id)).toEqual(['b']);
  });
});

describe('Home charts helpers (LF49 review)', () => {
  it('streakWeeks counts weeks in a row ending this week, or last week while this week is empty', () => {
    expect(hv.streakWeeks([{ lessons: 0 }, { lessons: 2 }, { lessons: 1 }, { lessons: 3 }])).toBe(3);
    expect(hv.streakWeeks([{ lessons: 1 }, { lessons: 0 }, { lessons: 2 }, { lessons: 0 }])).toBe(1);
    expect(hv.streakWeeks([{ lessons: 1 }, { lessons: 0 }, { lessons: 0 }])).toBe(0);
    expect(hv.streakWeeks([])).toBe(0);
  });
  it('barHeight scales to the tallest week with a stub for empty weeks', () => {
    expect(hv.barHeight(0, 5)).toBe(4);
    expect(hv.barHeight(5, 5)).toBe(100);
    expect(hv.barHeight(1, 50)).toBe(12);
  });
  it('shortWeek and overallPercent', () => {
    expect(hv.shortWeek('2026-11-03')).toBe('3 Nov');
    expect(hv.shortWeek('2026-09-21')).toBe('21 Sep');
    expect(hv.overallPercent({ lessons_done: 3, lessons_total: 10 })).toBe(30);
    expect(hv.overallPercent({ lessons_done: 0, lessons_total: 0 })).toBe(0);
    expect(hv.overallPercent(undefined)).toBe(0);
  });
});

describe('SW69: My progress and the started rule', () => {
  it('SW69-1 the ring is 100% when every course is finished, 0% with no courses, and as before with lessons to do', () => {
    const none = { lessons_done: 0, lessons_total: 0, active_courses: 0 };
    expect(hv.overallPercent(none, true)).toBe(100);
    expect(hv.overallPercent(none, false)).toBe(0);
    expect(hv.overallPercent({ lessons_done: 3, lessons_total: 10 }, true)).toBe(30);
    expect(hv.allFinished([])).toBe(false);
    expect(hv.allFinished([{ status: 'completed' }, { status: 'completed' }])).toBe(true);
    expect(hv.allFinished([{ status: 'completed' }, { status: 'active' }])).toBe(false);
    expect(hv.allFinished([{ status: 'completed' }, { status: 'expired' }])).toBe(false);
  });

  it('SW69-2 "all of your courses" is not said of one course', () => {
    expect(hv.finishedText(1)).toBe('You have finished your course');
    expect(hv.finishedText(3)).toBe('You have finished all 3 of your courses');
  });

  it('SW69-3 the label and the In progress filter share one rule', () => {
    expect(hv.isStarted({ progress_percent: 0, started_at: null })).toBe(false);
    expect(hv.activeStatusLabel({ progress_percent: 0, started_at: null })).toBe('Not started');
    expect(hv.isStarted({ progress_percent: 0, started_at: '2026-12-30T00:00:00Z' })).toBe(true);
    expect(hv.isStarted({ progress_percent: 20 })).toBe(true);
  });
});

describe('Completed tile (OP210)', () => {
  it('uses the API total, which still counts an earlier completion hidden after a re-enrol', () => {
    expect(hv.completedTileCount(home({ completed_total: 3 }), 2)).toBe(3);
    expect(hv.completedTileCount(home({ completed_total: 0 }), 0)).toBe(0);
  });
  it('falls back to the completed courses in the list with an older API, or before Home has loaded', () => {
    expect(hv.completedTileCount(home(), 2)).toBe(2);
    expect(hv.completedTileCount(null, 1)).toBe(1);
  });
});

// Learner screen items batch (user 2026-12-10).
describe('OP231 "Started" for an opened course with no lesson done', () => {
  it('Home due row: never opened "Not started", opened at 0% "Started", with progress the percent', () => {
    expect(hv.dueRowLabel({ progress_percent: 0, started_at: null })).toBe('Not started');
    expect(hv.dueRowLabel({ progress_percent: 0, started_at: '2026-12-09T10:00:00Z' })).toBe('Started');
    expect(hv.dueRowLabel({ progress_percent: 40, started_at: '2026-12-09T10:00:00Z' })).toBe('40%');
    expect(hv.dueRowLabel({ progress_percent: 0 })).toBe('Not started'); // older API without the field
  });

  it('My Courses status of an active course: "Not started", "Started", "In progress"', () => {
    expect(hv.activeStatusLabel({ progress_percent: 0, started_at: null })).toBe('Not started');
    expect(hv.activeStatusLabel({ progress_percent: 0, started_at: '2026-12-09T10:00:00Z' })).toBe('Started');
    expect(hv.activeStatusLabel({ progress_percent: 25, started_at: '2026-12-09T10:00:00Z' })).toBe('In progress');
  });
});

// OP258 (user 2026-12-17): a course opened at 0% says "Resume", on the due row and on the next-step card.
describe('OP258 "Resume" for an opened course with no lesson done', () => {
  const opened = '2026-12-09T10:00:00Z';
  it('HV-due-01 Home due row button: never opened "Start"; opened at 0% or with progress "Resume"', () => {
    expect(hv.dueRowButton({ progress_percent: 0, started_at: null })).toBe('Start');
    expect(hv.dueRowButton({ progress_percent: 0 })).toBe('Start'); // older API without the field
    expect(hv.dueRowButton({ progress_percent: 0, started_at: opened })).toBe('Resume');
    expect(hv.dueRowButton({ progress_percent: 40, started_at: opened })).toBe('Resume');
  });

  it('HV-next-01 next-step card: never opened "Start course"; opened at 0% "Resume"; 90% and up "Finish"', () => {
    const btn = (h: LearnerHomeResponse) => hv.nextButton(hv.pickNextStep(h)!);
    expect(btn(home({ due_soon: [due('a', 3, 0)] }))).toBe('Start course');
    expect(btn(home({ due_soon: [{ ...due('a', 3, 0), started_at: opened }] }))).toBe('Resume');
    // An older API without started_at: a due course that is also in Continue learning was opened.
    expect(btn(home({ due_soon: [due('a', 3, 0)], continue_learning: [cont('a', 0)] }))).toBe('Resume');
    expect(btn(home({ continue_learning: [cont('x', 0)] }))).toBe('Resume');
    expect(btn(home({ not_started: [ns('n1')] }))).toBe('Start course');
    expect(btn(home({ due_soon: [{ ...due('a', 3, 92), started_at: opened }] }))).toBe('Finish');
  });
});

describe('OP248 phone Home line with every completion', () => {
  it('"N courses completed", "1 course completed", nothing at 0', () => {
    expect(hv.completedLine(3)).toBe('3 courses completed');
    expect(hv.completedLine(1)).toBe('1 course completed');
    expect(hv.completedLine(0)).toBe('');
  });
});

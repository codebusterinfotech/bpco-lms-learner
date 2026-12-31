// src/app/features/learn/library/home-view.ts
// LF49 (user OK 2026-11-13): which course Home puts first ("Your next step"), the line under
// the greeting, and which lists leave out a course already shown higher up. Plain functions
// so they are unit-tested on their own (home-view.spec.ts).
import type {
  ContinueLearningItem,
  CourseCompact,
  DueSoonItem,
  LearnerHomeResponse,
  NotStartedItem,
} from '../models/learner.models';

export type NextKind = 'overdue' | 'due' | 'resume' | 'new';

export interface NextStep {
  kind: NextKind;
  enrolmentId: string;
  course: CourseCompact;
  progress: number;
  lesson: ContinueLearningItem['current_lesson'] | null;
  dueDate: string | null;
  /** Days until due (negative = overdue); null without a due date. */
  days: number | null;
  /** OP258: the learner has opened the course (0% included), so the button says "Resume". */
  started: boolean;
}

/** Not started: the LF49 list, or the older recently_enrolled list (no due dates) from an older API. */
export function notStartedOf(home: LearnerHomeResponse | null): NotStartedItem[] {
  if (!home) return [];
  return home.not_started ?? home.recently_enrolled.map((r) => ({ ...r, due_date: null }));
}

/**
 * OP210 (user 2026-12-05): the Completed tile. After a re-enrol the earlier completed enrolment is
 * hidden from the lists, but it still counts here; the API's completed_total says so. An older API
 * without it falls back to the completed courses in the list.
 */
export function completedTileCount(home: LearnerHomeResponse | null, listCompleted: number): number {
  return home?.completed_total ?? listCompleted;
}

/**
 * The single most useful course to open: the most overdue one, else the nearest due one,
 * else the one opened last, else the newest not started. Null when there is nothing to do.
 */
export function pickNextStep(home: LearnerHomeResponse | null): NextStep | null {
  if (!home) return null;
  const cl = new Map(home.continue_learning.map((c) => [c.enrolment_id, c]));
  const fromDue = (d: DueSoonItem, kind: NextKind): NextStep => ({
    kind, enrolmentId: d.enrolment_id, course: d.course, progress: d.progress_percent,
    lesson: cl.get(d.enrolment_id)?.current_lesson ?? null, dueDate: d.due_date, days: d.days_until_due,
    // OP258: opened if the API says so, or (older API) it is also in Continue learning.
    started: d.progress_percent > 0 || !!d.started_at || cl.has(d.enrolment_id),
  });
  const overdue = home.due_soon.filter((d) => d.is_overdue).sort((a, b) => a.days_until_due - b.days_until_due);
  if (overdue[0]) return fromDue(overdue[0], 'overdue');
  const due = home.due_soon.filter((d) => !d.is_overdue).sort((a, b) => a.days_until_due - b.days_until_due);
  if (due[0]) return fromDue(due[0], 'due');
  const c = home.continue_learning[0];
  if (c) {
    return { kind: 'resume', enrolmentId: c.enrolment_id, course: c.course, progress: c.progress_percent, lesson: c.current_lesson, dueDate: c.due_date, days: null, started: true };
  }
  const n = notStartedOf(home)[0];
  if (n) return { kind: 'new', enrolmentId: n.enrolment_id, course: n.course, progress: 0, lesson: null, dueDate: n.due_date, days: null, started: false };
  return null;
}

/** Where the next-step card opens: the lesson to resume, else the course page. */
export function nextLink(n: NextStep): (string)[] {
  return n.lesson ? ['/courses', n.enrolmentId, 'lessons', n.lesson.id] : ['/courses', n.enrolmentId];
}

export function nextButton(n: NextStep): string {
  // OP258: only a course never opened says "Start course"; opened at 0% resumes.
  if (n.kind === 'new' || !n.started) return 'Start course';
  return n.progress >= 90 ? 'Finish' : 'Resume';
}

export function nextEyebrow(n: NextStep): string {
  const d = n.days ?? 0;
  switch (n.kind) {
    case 'overdue': {
      const k = Math.abs(d);
      return `Your next step · overdue by ${k} ${k === 1 ? 'day' : 'days'}`;
    }
    case 'due':
      return `Your next step · ${d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due in ${d} days`}`;
    case 'resume':
      return 'Your next step · pick up where you left off';
    case 'new':
      return 'Your next step · new for you';
  }
}

export type LineTone = 'red' | 'amber' | 'green';

export interface HeaderLine {
  lead: string;
  rest: string;
  tone: LineTone;
}

/** The line under the greeting, worst news first. */
export function headerLine(c: { overdue: number; dueWeek: number; inProgress: number; notStarted: number; active: number; completed: number }): HeaderLine {
  const courses = (n: number) => `${n} ${n === 1 ? 'course' : 'courses'}`;
  if (c.overdue > 0) return { lead: `${courses(c.overdue)} ${c.overdue === 1 ? 'is' : 'are'} overdue.`, rest: 'Start there.', tone: 'red' };
  if (c.dueWeek > 0) return { lead: `${courses(c.dueWeek)} ${c.dueWeek === 1 ? 'is' : 'are'} due this week.`, rest: '', tone: 'amber' };
  if (c.inProgress === 0 && c.notStarted > 0) return { lead: `You have ${courses(c.notStarted)} to start.`, rest: 'Here is a good first one.', tone: 'amber' };
  if (c.active === 0 && c.completed > 0) return { lead: 'All done. Nice work.', rest: 'New courses will show here when they are assigned.', tone: 'green' };
  return { lead: "You're all caught up.", rest: 'Keep the momentum going.', tone: 'green' };
}

/** Lists below leave out what is already shown higher up. */
export function without<T extends { enrolment_id: string }>(list: T[], ...ids: (string | null | undefined)[]): T[] {
  const skip = new Set(ids.filter((x): x is string => !!x));
  return list.filter((x) => !skip.has(x.enrolment_id));
}

// ---- LF49 review (user 2026-11-14): charts and quiz results on Home ----------------------

/** Weeks in a row with at least one lesson finished, ending this week (or last week, while this week is still empty). */
export function streakWeeks(weeks: { lessons: number }[]): number {
  let i = weeks.length - 1;
  if (i >= 0 && weeks[i].lessons === 0) i -= 1; // this week has not started yet: count from last week
  let n = 0;
  for (; i >= 0 && weeks[i].lessons > 0; i--) n += 1;
  return n;
}

/** Bar height in percent of the tallest week; a small stub for empty weeks so the row still reads as a chart. */
export function barHeight(lessons: number, max: number): number {
  if (lessons <= 0 || max <= 0) return 4;
  return Math.max(12, Math.round((lessons / max) * 100));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "3 Nov" from "2026-11-03" (fixed names: the browser locale wrote "Sept"). */
export function shortWeek(weekStart: string): string {
  const d = new Date(`${weekStart}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** SW69: there are courses and every one is completed. */
export function allFinished(courses: { status: string }[]): boolean {
  return courses.length > 0 && courses.every((c) => c.status === 'completed');
}

/** SW69: the start of the "all done" line; one course is not "all 1 of your courses". */
export function finishedText(completed: number): string {
  return completed === 1 ? 'You have finished your course' : `You have finished all ${completed} of your courses`;
}

/** Share of required lessons done over active courses, 0 to 100. SW69: with none left to do, 100 when every course is finished. */
export function overallPercent(p: { lessons_done: number; lessons_total: number } | undefined, finished = false): number {
  if (!p || p.lessons_total <= 0) return finished ? 100 : 0;
  return Math.min(100, Math.round((p.lessons_done / p.lessons_total) * 100));
}

/** Home "Due and overdue" row label. OP231 (user 2026-12-10, a): opened at 0% is "Started". */
export function dueRowLabel(d: { progress_percent: number; started_at?: string | null }): string {
  if (d.progress_percent > 0) return `${d.progress_percent}%`;
  return d.started_at ? 'Started' : 'Not started';
}

/** Home "Due and overdue" row button. OP258 (user 2026-12-17): opened at 0% is "Resume", like its "Started" label. */
export function dueRowButton(d: { progress_percent: number; started_at?: string | null }): string {
  return d.progress_percent > 0 || d.started_at ? 'Resume' : 'Start';
}

/** SW69: a course is started once it was opened or has progress. The label below and the "In progress" filter (the API's started=true) use this rule. */
export function isStarted(c: { progress_percent: number; started_at?: string | null }): boolean {
  return c.progress_percent > 0 || !!c.started_at;
}

/** My Courses status of an active course. OP231: opened at 0% is "Started". */
export function activeStatusLabel(c: { progress_percent: number; started_at?: string | null }): string {
  if (!isStarted(c)) return 'Not started';
  return c.progress_percent > 0 ? 'In progress' : 'Started';
}

/** OP248 (user 2026-12-10, a): the phone Home line with every completion (the desktop tile's count). */
export function completedLine(n: number): string {
  if (n <= 0) return '';
  return `${n} ${n === 1 ? 'course' : 'courses'} completed`;
}

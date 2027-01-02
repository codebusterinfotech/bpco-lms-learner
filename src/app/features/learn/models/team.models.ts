/** SW52: the answer of GET /learner/team. */
export interface TeamPost {
  designation: { id: number; name: string; dgName: string };
  place: { id: number; type: string; kind: string; name: string; nameG: string | null; path: string[] };
}
/** SW58: how far a person is with one course. */
export interface TeamProgress {
  state: 'completed' | 'in_progress' | 'not_started' | 'ended';
  late: boolean;
  percent: number;
  startedAt: string | null;
  lastSeenAt: string | null;
  completedAt: string | null;
  dueDate: string | null;
}
/** SW58: a course that people below me have. */
export interface TeamCourse {
  id: string;
  title: string;
  people: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  ended: number;
  late: number;
  averagePercent: number;
  /** SW63: the ticked designations of the course that are lower than mine. */
  tickedFor?: string[];
}
/** SW75: `people` = the people below me who have a course, each counted once; completed = all their courses. */
export interface TeamCoursesResponse { items: TeamCourse[]; people: { all: number; completed: number } }
export type TeamMemberCourse = TeamProgress & { id: string; title: string };
export type TeamState = 'completed' | 'in_progress' | 'not_started' | 'late' | 'pending';
export interface TeamMember {
  id: string;
  name: string;
  employeeId: string | null;
  /** The designations inside my part, the highest first. */
  posts: TeamPost[];
  /** SW71: completed, inProgress, notStarted and ended add up to assigned. */
  courses: { assigned: number; completed: number; inProgress: number; notStarted: number; ended: number; overdue: number };
  /** SW58: only when the list is asked for one course. */
  course?: TeamProgress;
}
export interface TeamResponse {
  mine: TeamPost[];
  designations: { id: number; name: string; dgName: string; count: number }[];
  items: TeamMember[];
  page: number;
  pageSize: number;
  /** With the search and the filter. */
  totalItems: number;
  /** Everybody below me. */
  total: number;
}
export interface TeamQuery { q?: string; designationId?: number; courseId?: string; state?: TeamState; page?: number }

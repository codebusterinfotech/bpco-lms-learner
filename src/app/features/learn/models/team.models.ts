/** SW52: the answer of GET /learner/team. */
export interface TeamPost {
  designation: { id: number; name: string; dgName: string };
  place: { id: number; type: string; kind: string; name: string; nameG: string | null; path: string[] };
}
export interface TeamMember {
  id: string;
  name: string;
  employeeId: string | null;
  /** The designations inside my part, the highest first. */
  posts: TeamPost[];
  courses: { assigned: number; completed: number; overdue: number };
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
export interface TeamQuery { q?: string; designationId?: number; page?: number }

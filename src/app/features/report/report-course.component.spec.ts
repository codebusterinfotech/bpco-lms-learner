// SW72: one course of the report, with its karyakar. The API is mocked.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamCourse, TeamMember, TeamProgress, TeamResponse } from '../learn/models/team.models';
import { ReportCourseComponent } from './report-course.component';

const course = (over: Partial<TeamCourse> = {}): TeamCourse => ({ id: 'c1', title: 'Course One', people: 10, completed: 4, inProgress: 3, notStarted: 2, ended: 1, late: 2, averagePercent: 55, ...over });
const member = (n: number, over: Partial<TeamProgress> = {}): TeamMember => ({
  id: `u${n}`, name: `Person ${n}`, employeeId: `7000${n}`,
  posts: [{ designation: { id: 6, name: 'Nirdeshak', dgName: 'N' }, place: { id: n, type: 'xetra', kind: 'Xetra', name: `Place ${n}`, nameG: null, path: [] } }],
  courses: { assigned: 1, completed: 0, inProgress: 1, notStarted: 0, ended: 0, overdue: 0 },
  course: { state: 'in_progress', late: false, percent: 40, startedAt: null, lastSeenAt: '2027-01-02T08:00:00Z', completedAt: null, dueDate: null, ...over },
});
const answer = (items: TeamMember[], more: Partial<TeamResponse> = {}): TeamResponse => ({ mine: [], designations: [{ id: 6, name: 'Nirdeshak', dgName: 'N', count: 2 }], items, page: 1, pageSize: 25, totalItems: items.length, total: 10, ...more });

describe('SW72 Report of one course', () => {
  const api = { getTeam: vi.fn(), getTeamCourses: vi.fn() };
  let fixture: ComponentFixture<ReportCourseComponent>;
  const page = () => fixture.nativeElement as HTMLElement;
  const clean = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
  const rows = () => Array.from(page().querySelectorAll('[data-testid="report-course-people"] tbody tr')).map((r) => Array.from(r.children).map(clean));
  const button = (name: string) => Array.from(page().querySelectorAll('button')).find((b) => clean(b) === name)!;
  const settle = async () => { await new Promise((r) => setTimeout(r)); await fixture.whenStable(); fixture.detectChanges(); };
  const open = async (id = 'c1') => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }, { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ courseId: id })) } }] });
    fixture = TestBed.createComponent(ReportCourseComponent);
    fixture.detectChanges();
    await settle();
  };
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()));

  it('TM-F21 SW72: the course title and numbers on top, the karyakar of the course below', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course({ id: 'c0', title: 'Other' }), course()] });
    api.getTeam.mockResolvedValue(answer([member(1, { late: true }), member(2, { state: 'completed', percent: 100, completedAt: '2027-01-01T08:00:00Z' }), member(3, { state: 'not_started', percent: 0, lastSeenAt: null })]));
    await open();
    expect(clean(page().querySelector('h1'))).toBe('Course One');
    expect(page().querySelector('.back')!.getAttribute('href')).toBe('/report');
    expect(Array.from(page().querySelectorAll('.tile')).map(clean)).toEqual(['People 10', 'Completed 4', 'In progress 3', 'Not opened 2', 'Overdue 2']);
    expect(clean(page())).toContain('Access ended for 1 of the 10 people.');
    expect(rows().map((r) => r.slice(1))).toEqual([
      ['Nirdeshak Place 1 (Xetra)', 'In progress Overdue', '2 Jan 2027', '-', '40%'],
      ['Nirdeshak Place 2 (Xetra)', 'Completed', '2 Jan 2027', '1 Jan 2027', '100%'],
      ['Nirdeshak Place 3 (Xetra)', 'Not opened', '-', '-', '0%'],
    ]);
    expect(rows()[0][0]).toContain('70001');
    expect(api.getTeam).toHaveBeenCalledExactlyOnceWith({ courseId: 'c1', q: undefined, designationId: undefined, state: undefined, page: 1 });
  });

  it('TM-F22 SW72: a number and a designation filter the list, "Load more" keeps them, the course is asked once', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course()] });
    api.getTeam.mockResolvedValue(answer([member(1)], { totalItems: 2 }));
    await open();
    button('Not opened 2').click();
    await settle();
    expect(button('Not opened 2').getAttribute('aria-pressed')).toBe('true');
    const select = page().querySelector<HTMLSelectElement>('select')!;
    select.value = '6';
    select.dispatchEvent(new Event('change'));
    await settle();
    api.getTeam.mockResolvedValue(answer([member(2)], { totalItems: 2, page: 2 }));
    button('Load more').click();
    await settle();
    expect(api.getTeam).toHaveBeenLastCalledWith({ courseId: 'c1', q: undefined, designationId: 6, state: 'not_started', page: 2 });
    expect(rows()).toHaveLength(2);
    expect(clean(page())).toContain('Showing 2 of 2');
    expect(api.getTeamCourses).toHaveBeenCalledTimes(1);
  });

  it('TM-F23 SW72: nobody has it, not my course, nobody found and a failed load each say so', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course({ people: 0 })] });
    await open();
    expect(clean(page().querySelector('h1'))).toBe('Course One');
    expect(clean(page())).toContain('Nobody has this course yet.');
    TestBed.resetTestingModule();
    await open('other');
    expect(clean(page())).toContain('This course is not in your report.');
    expect(api.getTeam).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    api.getTeamCourses.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ items: [course()] });
    await open();
    expect(clean(page())).toContain("couldn't load the report");
    api.getTeam.mockResolvedValueOnce(answer([])).mockResolvedValueOnce(answer([member(1)]));
    button('Try again').click();
    await settle();
    expect(clean(page())).toContain('Nobody matches your search.');
    button('Show everyone').click();
    await settle();
    expect(rows()).toHaveLength(1);
  });
});

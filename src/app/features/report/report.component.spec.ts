// SW71: the report per course and per karyakar. The API is mocked.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamCourse, TeamMember, TeamResponse } from '../learn/models/team.models';
import { ReportComponent } from './report.component';

const course = (n: number, over: Partial<TeamCourse> = {}): TeamCourse => ({ id: `c${n}`, title: `Course ${n}`, people: 10, completed: 4, inProgress: 3, notStarted: 2, ended: 1, late: 2, averagePercent: 55, ...over });
const member = (n: number, over: Partial<TeamMember['courses']> = {}): TeamMember => ({
  id: `u${n}`, name: `Person ${n}`, employeeId: `7000${n}`,
  posts: [{ designation: { id: 6, name: 'Nirdeshak', dgName: 'N' }, place: { id: n, type: 'xetra', kind: 'Xetra', name: `Place ${n}`, nameG: null, path: [] } }],
  courses: { assigned: 3, completed: 2, inProgress: 0, notStarted: 1, ended: 0, overdue: 1, ...over },
});
const answer = (items: TeamMember[], more: Partial<TeamResponse> = {}): TeamResponse => ({ mine: [], designations: [{ id: 6, name: 'Nirdeshak', dgName: 'N', count: 2 }], items, page: 1, pageSize: 25, totalItems: items.length, total: 3, ...more });

describe('SW71 Report', () => {
  const api = { getTeam: vi.fn(), getTeamCourses: vi.fn(), getTeamMemberCourses: vi.fn() };
  let fixture: ComponentFixture<ReportComponent>;
  const page = () => fixture.nativeElement as HTMLElement;
  const clean = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
  const cells = (row: Element) => Array.from(row.children).map(clean);
  const rows = (id: string) => Array.from(page().querySelectorAll(`[data-testid="${id}"] tbody tr`));
  const button = (name: string) => Array.from(page().querySelectorAll('button')).find((b) => clean(b) === name)!;
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  const open = async (address = '/') => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }] });
    await TestBed.inject(Router).navigateByUrl(address);
    fixture = TestBed.createComponent(ReportComponent);
    fixture.detectChanges();
    await settle();
  };

  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    api.getTeamCourses.mockResolvedValue({ people: { all: 12, completed: 5 }, items: [course(1)] });
    api.getTeam.mockResolvedValue(answer([member(1)]));
  });
  afterEach(() => { environment.profileNumberLabel = null; });

  it('TM-F15 SW71: per course: each course with its numbers, and all courses together with each person once (SW75)', async () => {
    api.getTeamCourses.mockResolvedValue({ people: { all: 12, completed: 5 }, items: [course(1), course(2, { people: 0, completed: 0, inProgress: 0, notStarted: 0, ended: 0, late: 0, averagePercent: 0 }), course(3, { completed: 9, late: 0 })] });
    await open();
    expect(Array.from(page().querySelectorAll('.half h2')).map(clean)).toEqual(['Per course', 'Per karyakar']);
    expect(rows('report-people')).toHaveLength(1);
    expect(cells(rows('report-courses')[0])).toEqual(['Course 1', '10', '4', '6']);
    expect(cells(rows('report-courses')[1])).toEqual(['Course 2', '0', '0', '0']);
    expect(Array.from(page().querySelectorAll('[data-testid="report-courses"] thead th')).map(clean)).toEqual(['Course', 'Participants', 'Completed', 'Pending']);
    expect(Array.from(page().querySelectorAll('[data-testid="report-sum"] .tile')).map(clean)).toEqual(['Participants12', 'Completed5', 'Pending7']);
    expect(page().querySelector('.name a')!.getAttribute('href')).toBe('/report/course/c1');
  });

  it('TM-F16 SW71: per karyakar: each person with number, designation, place and numbers; pending = not completed (SW74)', async () => {
    environment.profileNumberLabel = 'Karyakar number';
    api.getTeam.mockResolvedValue(answer([member(1), member(2, { assigned: 0, completed: 0, notStarted: 0, overdue: 0 })]));
    await open();
    expect(cells(rows('report-people')[0])).toEqual(['Person 1Karyakar number: 70001Nirdeshak Place 1 (Xetra)', '3', '2', '1']);
    expect(cells(rows('report-people')[1]).slice(1)).toEqual(['0', '0', '0']);
    expect(page().querySelectorAll('[aria-expanded]').length).toBe(1);
  });

  it('TM-F17 SW74: the report has no download; without courses it says so', async () => {
    api.getTeamCourses.mockResolvedValue({ people: { all: 12, completed: 5 }, items: [] });
    await open();
    expect(clean(page())).toContain('have no courses yet');
    expect(clean(page())).not.toContain('Download');
  });

  it('TM-F19 SW71: a person opens to the courses; "Load more" adds people', async () => {
    api.getTeam.mockResolvedValueOnce(answer([member(1)], { totalItems: 2 })).mockResolvedValueOnce(answer([member(2)], { totalItems: 2, page: 2 }));
    const p = { percent: 40, startedAt: null, lastSeenAt: null, completedAt: null, dueDate: null };
    api.getTeamMemberCourses.mockResolvedValue({ items: [{ id: 'c1', title: 'Course 1', state: 'in_progress', late: true, ...p }, { id: 'c2', title: 'Course 2', state: 'completed', late: false, ...p }, { id: 'c3', title: 'Course 3', state: 'ended', late: false, ...p }, { id: 'c4', title: 'Course 4', state: 'not_started', late: false, ...p }] });
    await open('/?by=karyakar');
    button('Person 1').click();
    await settle();
    expect(Array.from(page().querySelectorAll('[data-testid="report-person-courses"] li')).map(clean)).toEqual(['Course 1Pending', 'Course 2Completed', 'Course 3Pending', 'Course 4Pending']);
    button('Load more').click();
    await settle();
    expect(api.getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: undefined, page: 2 });
    expect(clean(page())).toContain('Showing 2 of 2');
  });

  it('TM-F20 SW71: a failed load, nobody found and nobody below each say so', async () => {
    api.getTeamCourses.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ people: { all: 1, completed: 0 }, items: [course(1)] });
    await open();
    expect(clean(page())).toContain("couldn't load the report");
    button('Try again').click();
    await settle();
    expect(rows('report-courses')).toHaveLength(1);
    TestBed.resetTestingModule();
    api.getTeam.mockResolvedValueOnce(answer([], { totalItems: 0 })).mockResolvedValueOnce(answer([], { total: 0 }));
    await open('/?by=karyakar');
    expect(clean(page())).toContain('Nobody matches your search.');
    button('Show everyone').click();
    await settle();
    expect(clean(page())).toContain('There is nobody below you yet.');
  });

  it('TM-F24 SW72: both reports show 5 lines; "View all" opens one with every line; back shows both without the search', async () => {
    api.getTeamCourses.mockResolvedValue({ people: { all: 12, completed: 5 }, items: [1, 2, 3, 4, 5, 6, 7].map((n) => course(n)) });
    api.getTeam.mockResolvedValue(answer([1, 2, 3, 4, 5, 6].map((n) => member(n)), { totalItems: 88 }));
    await open();
    expect([rows('report-courses').length, rows('report-people').length]).toEqual([5, 5]);
    expect(page().querySelector('input')).toBeNull();
    expect(Array.from(page().querySelectorAll('a.all')).map((a) => [clean(a), a.getAttribute('href')])).toEqual([['View all (7)', '/report?by=course'], ['View all (88)', '/report?by=karyakar']]);
    const go = async (address: string) => { await TestBed.inject(Router).navigateByUrl(address); await settle(); };
    await go('/?by=course');
    expect([rows('report-courses').length, rows('report-people').length]).toEqual([7, 0]);
    expect(page().querySelector('.back')!.getAttribute('href')).toBe('/report');
    await go('/?by=karyakar');
    expect([rows('report-courses').length, rows('report-people').length]).toEqual([0, 6]);
    const select = page().querySelector<HTMLSelectElement>('select')!;
    select.value = '6';
    select.dispatchEvent(new Event('change'));
    await settle();
    await go('/');
    expect(api.getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: undefined, page: 1 });
    expect([rows('report-courses').length, rows('report-people').length]).toEqual([5, 5]);
  });
});

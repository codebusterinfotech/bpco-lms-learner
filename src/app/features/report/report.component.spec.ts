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
  const api = { getTeam: vi.fn(), getTeamCourses: vi.fn(), getTeamMemberCourses: vi.fn(), getTeamReport: vi.fn() };
  let fixture: ComponentFixture<ReportComponent>;
  const page = () => fixture.nativeElement as HTMLElement;
  const clean = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
  const cells = (row: Element) => Array.from(row.children).map(clean);
  const rows = (id: string) => Array.from(page().querySelectorAll(`[data-testid="${id}"] tbody tr`));
  const button = (name: string) => Array.from(page().querySelectorAll('button')).find((b) => clean(b) === name)!;
  const download = (n: 0 | 1) => page().querySelectorAll<HTMLButtonElement>('.btn--main')[n];
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  const open = async (address = '/') => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LearnerApiClient, useValue: api }] });
    await TestBed.inject(Router).navigateByUrl(address);
    fixture = TestBed.createComponent(ReportComponent);
    fixture.detectChanges();
    await settle();
  };
  const saved: string[] = [];

  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    saved.length = 0;
    api.getTeamCourses.mockResolvedValue({ items: [course(1)] });
    api.getTeam.mockResolvedValue(answer([member(1)]));
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:report');
    globalThis.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
  });
  afterEach(() => { environment.profileNumberLabel = null; vi.restoreAllMocks(); });

  it('TM-F15 SW71: per course: each course with its numbers, and all courses together', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course(1), course(2, { people: 0, completed: 0, inProgress: 0, notStarted: 0, ended: 0, late: 0, averagePercent: 0 }), course(3, { completed: 9, late: 0 })] });
    await open();
    expect(Array.from(page().querySelectorAll('.half h2')).map(clean)).toEqual(['Per course', 'Per karyakar']);
    expect(rows('report-people')).toHaveLength(1);
    expect(cells(rows('report-courses')[0])).toEqual(['Course 1', '10', '4', '3', '2', '1', '2', '55%']);
    expect(cells(rows('report-courses')[1]).at(-1)).toBe('-');
    expect(Array.from(page().querySelectorAll('[data-testid="report-sum"] .tile')).map(clean)).toEqual(['Courses3', 'Courses given20', 'Completed13 65%', 'Overdue2']);
    expect(page().querySelector('.name a')!.getAttribute('href')).toBe('/report/course/c1');
  });

  it('TM-F16 SW71: per karyakar: each person with number, designation, place and numbers; "Access ended" only when somebody has it', async () => {
    environment.profileNumberLabel = 'Karyakar number';
    api.getTeam.mockResolvedValue(answer([member(1), member(2, { assigned: 0, completed: 0, notStarted: 0, overdue: 0 })]));
    await open();
    expect(cells(rows('report-people')[0])).toEqual(['Person 1Karyakar number: 70001Nirdeshak Place 1 (Xetra)', '3', '2', '0', '1', '1', '67%']);
    expect(cells(rows('report-people')[1]).at(-1)).toBe('-');
    expect(page().querySelectorAll('[aria-expanded]').length).toBe(1);
  });

  it('TM-F17 SW71: "Download" saves the shown report; per karyakar with the search and the designation', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course(1)] });
    api.getTeam.mockResolvedValue(answer([member(1)]));
    api.getTeamReport.mockResolvedValue(new Blob(['x']));
    await open();
    download(0).click();
    await settle();
    expect(api.getTeamReport).toHaveBeenLastCalledWith('courses', undefined);
    await TestBed.inject(Router).navigateByUrl('/?by=karyakar');
    await settle();
    const select = page().querySelector<HTMLSelectElement>('select')!;
    select.value = '6';
    select.dispatchEvent(new Event('change'));
    await settle();
    download(0).click();
    await settle();
    expect(api.getTeamReport).toHaveBeenLastCalledWith('people', { q: undefined, designationId: 6 });
    expect(saved).toEqual([expect.stringMatching(/^course-report-\d{4}-\d\d-\d\d\.csv$/), expect.stringMatching(/^karyakar-report-\d{4}-\d\d-\d\d\.csv$/)]);
  });

  it('TM-F18 SW71: a failed download says so and can be tried again; an empty report has nothing to download', async () => {
    api.getTeamCourses.mockResolvedValue({ items: [course(1)] });
    api.getTeamReport.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(new Blob(['x']));
    await open();
    download(0).click();
    await settle();
    expect(clean(page())).toContain('Could not download the report.');
    download(0).click();
    await settle();
    expect(clean(page())).not.toContain('Could not download the report.');
    expect(saved).toHaveLength(1);
    TestBed.resetTestingModule();
    api.getTeamCourses.mockResolvedValue({ items: [] });
    await open();
    expect(clean(page())).toContain('have no courses yet');
    expect(download(0).disabled).toBe(true);
  });

  it('TM-F19 SW71: a person opens to the courses; "Load more" adds people', async () => {
    api.getTeam.mockResolvedValueOnce(answer([member(1)], { totalItems: 2 })).mockResolvedValueOnce(answer([member(2)], { totalItems: 2, page: 2 }));
    const p = { percent: 40, startedAt: null, lastSeenAt: null, completedAt: null, dueDate: null };
    api.getTeamMemberCourses.mockResolvedValue({ items: [{ id: 'c1', title: 'Course 1', state: 'in_progress', late: true, ...p }, { id: 'c2', title: 'Course 2', state: 'completed', late: false, ...p }, { id: 'c3', title: 'Course 3', state: 'ended', late: false, ...p }, { id: 'c4', title: 'Course 4', state: 'not_started', late: false, ...p }] });
    await open('/?by=karyakar');
    button('Person 1').click();
    await settle();
    expect(Array.from(page().querySelectorAll('[data-testid="report-person-courses"] li')).map(clean)).toEqual(['Course 140% doneOverdue', 'Course 2Completed', 'Course 340% done, access ended', 'Course 4Not opened']);
    button('Load more').click();
    await settle();
    expect(api.getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: undefined, page: 2 });
    expect(clean(page())).toContain('Showing 2 of 2');
  });

  it('TM-F20 SW71: a failed load, nobody found and nobody below each say so', async () => {
    api.getTeamCourses.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ items: [course(1)] });
    await open();
    expect(clean(page())).toContain("couldn't load the report");
    expect(download(0).disabled).toBe(true);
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
    api.getTeamCourses.mockResolvedValue({ items: [1, 2, 3, 4, 5, 6, 7].map((n) => course(n)) });
    api.getTeam.mockResolvedValue(answer([1, 2, 3, 4, 5, 6].map((n) => member(n)), { totalItems: 88 }));
    await open();
    expect([rows('report-courses').length, rows('report-people').length]).toEqual([5, 5]);
    expect(page().querySelector('input')).toBeNull();
    expect(Array.from(page().querySelectorAll('a.btn--more')).map((a) => [clean(a), a.getAttribute('href')])).toEqual([['View all (7)', '/report?by=course'], ['View all (88)', '/report?by=karyakar']]);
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

// SW52: "My Team", the people below the signed-in person. The API is mocked.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamMember, TeamProgress, TeamResponse } from '../learn/models/team.models';
import { TeamComponent } from './team.component';

const post = (id: number, name: string, placeId: number, place: string, kind: string) => ({
  designation: { id, name, dgName: name }, place: { id: placeId, type: 'zone', kind, name: place, nameG: null, path: [] },
});
const member = (n: number, over: Partial<TeamMember['courses']> = { assigned: 3, completed: 2, inProgress: 1, overdue: 1 }): TeamMember => ({
  id: `u${n}`, name: `Person ${n}`, employeeId: `7000${n}`, posts: [post(6, 'Nirdeshak', 40 + n, `Place ${n}`, 'Xetra')],
  courses: { assigned: 0, completed: 0, inProgress: 0, notStarted: 0, ended: 0, overdue: 0, ...over },
});
const answer = (items: TeamMember[], more: Partial<TeamResponse> = {}): TeamResponse => ({
  mine: [post(2, 'Department Admin', 30, 'Zone A', 'Zone')],
  designations: [{ id: 5, name: 'Sanyojak', dgName: 'S', count: 1 }, { id: 6, name: 'Nirdeshak', dgName: 'N', count: 2 }],
  items, page: 1, pageSize: 25, totalItems: items.length, total: 3, ...more,
});

describe('SW52 My Team', () => {
  const getTeam = vi.fn();
  const getTeamCourses = vi.fn();
  const getTeamMemberCourses = vi.fn();
  let fixture: ComponentFixture<TeamComponent>;
  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  const open = async (address?: string) => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LearnerApiClient, useValue: { getTeam, getTeamCourses, getTeamMemberCourses } }] });
    if (address) await TestBed.inject(Router).navigateByUrl(address);
    fixture = TestBed.createComponent(TeamComponent);
    fixture.detectChanges();
    await settle();
  };
  const button = (name: string) => Array.from(page().querySelectorAll('button')).find((b) => b.textContent?.replace(/\s+/g, ' ').trim() === name)!;

  /** SW70: the designation filter is a list to choose from. */
  const choose = (label: string) => {
    const select = page().querySelector<HTMLSelectElement>('select[aria-label="Designation"]')!;
    select.value = Array.from(select.options).find((o) => o.textContent!.trim() === label)!.value;
    select.dispatchEvent(new Event('change'));
  };
  const chosen = () => page().querySelector<HTMLSelectElement>('select[aria-label="Designation"]')!.selectedOptions[0].textContent!.trim();

  beforeEach(() => [getTeam, getTeamCourses, getTeamMemberCourses].forEach((f) => f.mockReset()));
  afterEach(() => { environment.profileNumberLabel = null; vi.useRealTimers(); });

  it('TM-F01 SW52: shows my designation, and each person with number, designation, place and courses', async () => {
    environment.profileNumberLabel = 'Karyakar number';
    getTeam.mockResolvedValue(answer([member(1), member(2, { assigned: 0, completed: 0, overdue: 0 }), member(3, { assigned: 1, completed: 1, overdue: 0 })]));
    await open();
    expect(page().querySelector('[data-testid="team-mine"]')!.textContent).toContain('Department Admin');
    const rows = Array.from(page().querySelectorAll('[data-testid="team-member"]')).map((r) => r.textContent!.replace(/\s+/g, ' '));
    expect(rows[0]).toContain('Person 1Karyakar number: 70001Nirdeshak Place 1 (Xetra)');
    expect(rows[0]).toContain('2 of 3 courses completed');
    expect(rows[0]).toContain('1 overdue');
    expect(rows[1]).toContain('No courses yet');
    expect(rows[2]).toContain('1 of 1 course completed');
    expect(rows[2]).not.toContain('overdue');
  });

  it('TM-F02 SW52: a designation filters the list; "All designations" takes the filter off', async () => {
    getTeam.mockResolvedValue(answer([member(1)]));
    await open();
    choose('Nirdeshak (2)');
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: 6, page: 1 });
    expect(chosen()).toBe('Nirdeshak (2)');
    choose('All designations (3)');
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: undefined, page: 1 });
  });

  it('TM-F03 SW52: "Load more" adds the next page and goes away at the end; a failure keeps the list', async () => {
    getTeam.mockResolvedValueOnce(answer([member(1)], { totalItems: 2 })).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(answer([member(2)], { totalItems: 2, page: 2 }));
    await open();
    button('Load more').click();
    await settle();
    expect(text()).toContain('Could not load more');
    expect(text()).toContain('Showing 1 of 2');
    button('Load more').click();
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(text()).toContain('Showing 2 of 2');
    expect(button('Load more')).toBeUndefined();
  });

  it('TM-F04 SW52: an answer of an older search does not replace the newer one', async () => {
    getTeam.mockResolvedValueOnce(answer([member(1)]));
    await open();
    let late!: (r: TeamResponse) => void;
    getTeam.mockReturnValueOnce(new Promise<TeamResponse>((r) => (late = r))).mockResolvedValueOnce(answer([member(3)]));
    choose('Sanyojak (1)');
    choose('Nirdeshak (2)');
    await settle();
    late(answer([member(2)]));
    await settle();
    expect(text()).toContain('Person 3');
    expect(text()).not.toContain('Person 2');
  });

  it('TM-F05 SW52: nobody below, nobody found, and a failed load each say so', async () => {
    getTeam.mockRejectedValueOnce(new Error('x'));
    await open();
    expect(text()).toContain("couldn't load the karyakar list");
    getTeam.mockResolvedValueOnce(answer([], { totalItems: 0 }));
    button('Try again').click();
    await settle();
    expect(text()).toContain('Nobody matches your search.');
    getTeam.mockResolvedValueOnce(answer([], { mine: [], designations: [], total: 0 }));
    button('Show everyone').click();
    await settle();
    expect(text()).toContain('There is nobody below you yet.');
  });

  it('TM-F13 SW70: the page is called "Karyakar", with the number of people; each person has the letters of the name', async () => {
    getTeam.mockResolvedValue(answer([{ ...member(1), name: '  ramesh  kumar patel ' }, { ...member(2), name: 'અમિત' }, { ...member(3), name: '' }]));
    await open();
    expect(page().querySelector('h1')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Karyakar 3 people');
    expect(text()).not.toContain('My Team');
    expect(Array.from(page().querySelectorAll('.avatar')).map((a) => a.textContent!.trim())).toEqual(['RP', 'અ', '?']);
  });

  it('TM-F14 SW70: "Show everyone" after a search puts the designation filter back to all', async () => {
    getTeam.mockResolvedValueOnce(answer([member(1)])).mockResolvedValueOnce(answer([], { totalItems: 0 })).mockResolvedValueOnce(answer([member(1)]));
    await open();
    choose('Sanyojak (1)');
    await settle();
    button('Show everyone').click();
    await settle();
    expect(chosen()).toBe('All designations (3)');
  });

  // --- SW58: which course, how far, and who has opened it ---
  const progress = (over: object) => ({ state: 'in_progress', late: false, percent: 40, startedAt: '2026-12-20T06:00:00Z', lastSeenAt: '2026-12-21T06:00:00Z', completedAt: null, dueDate: null, ...over }) as TeamProgress;
  const COURSE = { id: 'c1', title: 'Course 1', people: 3, completed: 1, inProgress: 1, notStarted: 1, ended: 0, late: 1, averagePercent: 46 };
  const list = () => answer([
    { ...member(1), course: progress({}) },
    { ...member(2), course: progress({ state: 'completed', percent: 100, completedAt: '2026-12-22T06:00:00Z' }) },
    { ...member(3), course: progress({ state: 'not_started', percent: 0, late: true, startedAt: null, lastSeenAt: null }) },
  ]);

  it('TM-F07 SW58: "Courses" shows each course with its people, and how many finished, are busy or never opened it', async () => {
    getTeam.mockResolvedValue(answer([member(1)]));
    getTeamCourses.mockResolvedValue({ items: [COURSE] });
    await open();
    expect(getTeamCourses).not.toHaveBeenCalled();
    button('Courses').click();
    await settle();
    expect(button('Courses').getAttribute('aria-pressed')).toBe('true');
    const card = page().querySelector('[data-testid="team-courses"]')!.textContent!.replace(/\s+/g, ' ');
    for (const t of ['Course 1', '46%', '3 people', '1 completed', '1 in progress', '1 not opened', '1 overdue']) expect(card).toContain(t);
    expect(page().querySelector('[data-testid="team-list"]')).toBeNull();
  });

  it('TM-F08 SW58: a course shows who has it, each with the progress; a state filters; "All courses" goes back', async () => {
    getTeam.mockImplementation(async () => list());
    getTeamCourses.mockResolvedValue({ items: [COURSE] });
    await open();
    await TestBed.inject(Router).navigate([], { queryParams: { view: 'courses', course: 'c1' } });
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith({ courseId: 'c1', page: 1 });
    expect(page().querySelector('h2')!.textContent).toBe('Course 1');
    const rows = Array.from(page().querySelectorAll('[data-testid="team-member"]')).map((r) => r.textContent!.replace(/\s+/g, ' '));
    expect(rows[0]).toContain('40% done, last opened 21 Dec 2026');
    expect(rows[1]).toContain('Completed on 22 Dec 2026');
    expect(rows[2]).toContain('Not opened yet');
    expect(rows[2]).toContain('Overdue');
    button('Not opened 1').click();
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith({ courseId: 'c1', state: 'not_started', page: 1 });
    button('‹ All courses').click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/?view=courses');
    expect(page().querySelector('[data-testid="team-courses"]')).not.toBeNull();
  });

  it('TM-F12 SW63: a course for a lower designation that nobody in my part has says so, on the card and inside', async () => {
    getTeam.mockResolvedValue(answer([], { total: 0, designations: [] }));
    getTeamCourses.mockResolvedValue({ items: [{ ...COURSE, title: 'For Ayojak', people: 0, completed: 0, inProgress: 0, notStarted: 0, late: 0, averagePercent: 0, tickedFor: ['Ayojak'] }] });
    await open('/?view=courses');
    const card = page().querySelector('[data-testid="team-courses"]')!.textContent!.replace(/\s+/g, ' ');
    expect(card).toContain('For Ayojak. Nobody in your part has it yet.');
    expect(card).not.toContain('0 people');
    page().querySelector<HTMLButtonElement>('.course')!.click();
    await settle();
    expect(page().querySelector('h2')!.textContent).toBe('For Ayojak');
    expect(text()).toContain('Nobody in your part has this course yet.');
  });

  it('TM-F11 SW58: opening or reloading the address of a course, or of the list, shows that page at once', async () => {
    getTeam.mockImplementation(async () => list());
    getTeamCourses.mockResolvedValue({ items: [COURSE] });
    await open('/?view=courses&course=c1');
    expect(page().querySelector('h2')!.textContent).toBe('Course 1');
    expect(getTeam).toHaveBeenLastCalledWith({ courseId: 'c1', page: 1 });
    TestBed.resetTestingModule();
    await open('/?view=courses');
    expect(page().querySelector('[data-testid="team-courses"]')).not.toBeNull();
    expect(page().querySelector('h2')).toBeNull();
  });

  it('TM-F09 SW58: "Show courses" opens the courses of one person; a failure can be tried again; "Hide courses" closes them', async () => {
    getTeam.mockResolvedValue(answer([member(1), member(2, { assigned: 0, completed: 0, overdue: 0 })]));
    getTeamMemberCourses.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ items: [{ id: 'c1', title: 'Course 1', ...progress({}) }] });
    await open();
    expect(page().querySelectorAll('[aria-expanded]').length).toBe(1);
    button('Show courses').click();
    await settle();
    expect(text()).toContain('Could not load the courses.');
    button('Try again').click();
    await settle();
    expect(getTeamMemberCourses).toHaveBeenLastCalledWith('u1');
    expect(page().querySelector('[data-testid="team-member-courses"]')!.textContent!.replace(/\s+/g, ' ')).toContain('Course 140% done');
    button('Hide courses').click();
    await settle();
    expect(page().querySelector('[data-testid="team-member-courses"]')).toBeNull();
  });

  it('TM-F10 SW58: no courses, and a failed load of the courses, each say so', async () => {
    getTeam.mockResolvedValue(answer([member(1)]));
    getTeamCourses.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ items: [] });
    await open();
    button('Courses').click();
    await settle();
    expect(text()).toContain("couldn't load the courses");
    button('Try again').click();
    await settle();
    expect(text()).toContain('The people below you have no courses yet.');
  });
});

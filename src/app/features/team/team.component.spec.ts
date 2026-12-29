// SW52: "My Team", the people below the signed-in person. The API is mocked.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { LearnerApiClient } from '../learn/data/learner-api.client';
import type { TeamMember, TeamResponse } from '../learn/models/team.models';
import { TeamComponent } from './team.component';

const post = (id: number, name: string, placeId: number, place: string, kind: string) => ({
  designation: { id, name, dgName: name }, place: { id: placeId, type: 'zone', kind, name: place, nameG: null, path: [] },
});
const member = (n: number, courses = { assigned: 3, completed: 2, overdue: 1 }): TeamMember => ({
  id: `u${n}`, name: `Person ${n}`, employeeId: `7000${n}`, posts: [post(6, 'Nirdeshak', 40 + n, `Place ${n}`, 'Xetra')], courses,
});
const answer = (items: TeamMember[], more: Partial<TeamResponse> = {}): TeamResponse => ({
  mine: [post(2, 'Department Admin', 30, 'Zone A', 'Zone')],
  designations: [{ id: 5, name: 'Sanyojak', dgName: 'S', count: 1 }, { id: 6, name: 'Nirdeshak', dgName: 'N', count: 2 }],
  items, page: 1, pageSize: 25, totalItems: items.length, total: 3, ...more,
});

describe('SW52 My Team', () => {
  const getTeam = vi.fn();
  let fixture: ComponentFixture<TeamComponent>;
  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  const open = async () => {
    TestBed.configureTestingModule({ providers: [{ provide: LearnerApiClient, useValue: { getTeam } }] });
    fixture = TestBed.createComponent(TeamComponent);
    fixture.detectChanges();
    await settle();
  };
  const button = (name: string) => Array.from(page().querySelectorAll('button')).find((b) => b.textContent?.replace(/\s+/g, ' ').trim() === name)!;

  beforeEach(() => getTeam.mockReset());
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

  it('TM-F02 SW52: a designation filters the list; "All" takes the filter off', async () => {
    getTeam.mockResolvedValue(answer([member(1)]));
    await open();
    button('Nirdeshak 2').click();
    await settle();
    expect(getTeam).toHaveBeenLastCalledWith({ q: undefined, designationId: 6, page: 1 });
    expect(button('Nirdeshak 2').getAttribute('aria-pressed')).toBe('true');
    button('All 3').click();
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
    button('Sanyojak 1').click();
    button('Nirdeshak 2').click();
    await settle();
    late(answer([member(2)]));
    await settle();
    expect(text()).toContain('Person 3');
    expect(text()).not.toContain('Person 2');
  });

  it('TM-F05 SW52: nobody below, nobody found, and a failed load each say so', async () => {
    getTeam.mockRejectedValueOnce(new Error('x'));
    await open();
    expect(text()).toContain("couldn't load your team");
    getTeam.mockResolvedValueOnce(answer([], { totalItems: 0 }));
    button('Try again').click();
    await settle();
    expect(text()).toContain('Nobody matches your search.');
    getTeam.mockResolvedValueOnce(answer([], { mine: [], designations: [], total: 0 }));
    button('Show everyone').click();
    await settle();
    expect(text()).toContain('There is nobody below you yet.');
  });
});

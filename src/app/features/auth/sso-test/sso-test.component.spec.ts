// SW26, SW41: the SSO test page (/sso-test): a sign-in button for every learner, behind an access code.
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SsoApiService, SsoTestPeople, SsoTestPerson } from '../../../core/api/sso-api.service';
import { SsoTestComponent } from './sso-test.component';

describe('SW41 SSO test page (learner app)', () => {
  const api = { testPeople: vi.fn(), testToken: vi.fn() };
  const assign = vi.fn();
  const CODE_KEY = 'sso-test-code';
  const PEOPLE: SsoTestPerson[] = [
    { name: 'Asha Example', number: '70001', designation: 'Nirdeshak' },
    { name: 'Bina Example', number: '70002', designation: null },
    { name: 'Chetan Example', number: '70003', designation: 'Karyakar' },
  ];
  const list = (items = PEOPLE, total = items.length, page = 1): SsoTestPeople => ({ items, total, page, limit: 50 });
  const refuse = (status: number, code?: string, message = 'refused') =>
    new HttpErrorResponse({ status, error: code ? { statusCode: status, code, message } : null });

  type Page = ComponentFixture<SsoTestComponent>;
  const settle = async (fixture: Page) => {
    await fixture.whenStable();
    await new Promise<void>((done) => setTimeout(done));
    fixture.detectChanges();
  };
  const open = async () => {
    TestBed.configureTestingModule({ providers: [{ provide: SsoApiService, useValue: api }] });
    const fixture = TestBed.createComponent(SsoTestComponent);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };
  /** Opens the page in a tab where the code was given before. */
  const openWithCode = () => {
    sessionStorage.setItem(CODE_KEY, 'page-code-1');
    return open();
  };
  const el = (fixture: Page, id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const text = (fixture: Page, id: string) => el(fixture, id)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const button = (fixture: Page, number: string) => el(fixture, `sso-test-login-${number}`) as HTMLButtonElement | null;
  const type = (fixture: Page, id: string, value: string) => {
    const input = el(fixture, id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const submit = async (fixture: Page, id: string) => {
    el(fixture, id)!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(fixture);
  };

  beforeEach(() => {
    api.testPeople.mockReset();
    api.testToken.mockReset();
    assign.mockReset();
    sessionStorage.removeItem(CODE_KEY);
    vi.stubGlobal('location', { ...window.location, origin: 'https://lms.example.com', assign });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.removeItem(CODE_KEY);
    environment.brandName = null;
  });

  it('STK-F20 SW41: the page asks for the access code first and shows nobody; the right code shows the learners and is kept for this tab', async () => {
    environment.brandName = 'BPCO';
    const fixture = await open();
    expect(text(fixture, 'sso-test-note')).toContain('For testing only');
    expect(text(fixture, 'sso-test-note')).toContain('the BPCO app');
    expect(api.testPeople).not.toHaveBeenCalled();
    expect(el(fixture, 'sso-test-code-form')).not.toBeNull();
    api.testPeople.mockResolvedValue(list());
    type(fixture, 'sso-test-code', '  page-code-1 ');
    await submit(fixture, 'sso-test-code-form');
    expect(api.testPeople).toHaveBeenCalledWith('page-code-1', '', 1);
    expect(el(fixture, 'sso-test-code-form')).toBeNull();
    expect(button(fixture, '70001')).not.toBeNull();
    expect(sessionStorage.getItem(CODE_KEY)).toBe('page-code-1');
  });

  it('STK-F21 SW41: each row has the name, the karyakar number, the designation when there is one, and a Login button', async () => {
    api.testPeople.mockResolvedValue(list());
    const fixture = await openWithCode();
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="sso-test-row-"]'));
    expect(rows).toHaveLength(3);
    const first = text(fixture, 'sso-test-row-70001');
    expect(first).toContain('Asha Example');
    expect(first).toContain('Karyakar number: 70001');
    expect(first).toContain('Designation: Nirdeshak');
    expect(text(fixture, 'sso-test-row-70002')).not.toContain('Designation');
    expect(button(fixture, '70001')?.textContent?.trim()).toBe('Login');
    expect(button(fixture, '70001')?.getAttribute('aria-label')).toBe('Login as Asha Example');
    expect(text(fixture, 'sso-test-count')).toBe('Showing 3 of 3');
    expect(el(fixture, 'sso-test-more')).toBeNull();
  });

  it('STK-F22 SW41: a wrong code says so and is forgotten; too many tries say to wait', async () => {
    const wrong = refuse(403, 'SSO_TEST_CODE_WRONG', 'This access code is not right.');
    api.testPeople.mockRejectedValueOnce(wrong);
    const fixture = await openWithCode(); // the code of this tab was changed on the server
    expect(el(fixture, 'sso-test-code-form')).not.toBeNull();
    expect(text(fixture, 'sso-test-error')).toContain('This access code is not right.');
    expect(sessionStorage.getItem(CODE_KEY)).toBeNull();
    api.testPeople.mockRejectedValueOnce(refuse(429, 'AUTH_RATE_LIMITED', 'Too many attempts, try again in 15 minutes.'));
    type(fixture, 'sso-test-code', 'another-guess');
    await submit(fixture, 'sso-test-code-form');
    expect(text(fixture, 'sso-test-error')).toContain('try again in 15 minutes');
    expect(el(fixture, 'sso-test-code-form')).not.toBeNull();
  });

  it('STK-F23 SW41: with the page switched off on the API it says so and how to switch it on, and shows no buttons', async () => {
    api.testPeople.mockRejectedValue(refuse(404, 'RESOURCE_NOT_FOUND'));
    const fixture = await openWithCode();
    expect(text(fixture, 'sso-test-off')).toContain('switched off');
    expect(text(fixture, 'sso-test-off')).toContain('SSO_TEST_CODE');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="sso-test-login-"]')).toHaveLength(0);
  });

  it('STK-F24 SW41: a list that cannot be loaded shows a message and "Try again" loads it', async () => {
    api.testPeople.mockRejectedValueOnce(refuse(0));
    const fixture = await openWithCode();
    expect(text(fixture, 'sso-test-failed')).toContain('could not be loaded');
    api.testPeople.mockResolvedValue(list());
    el(fixture, 'sso-test-retry')!.click();
    await settle(fixture);
    expect(el(fixture, 'sso-test-failed')).toBeNull();
    expect(button(fixture, '70001')).not.toBeNull();
  });

  it('STK-F25 SW41: a button asks the API for that learner and opens the address the client app would send the browser to, on this site', async () => {
    api.testPeople.mockResolvedValue(list());
    const fixture = await openWithCode();
    // Refused first: the message shows, nothing opens, and the buttons work again.
    api.testToken.mockRejectedValueOnce(refuse(404, 'SSO_TEST_PERSON_NOT_FOUND', 'No learner has this number.'));
    button(fixture, '70002')!.click();
    await settle(fixture);
    expect(text(fixture, 'sso-test-error')).toContain('No learner has this number.');
    api.testToken.mockResolvedValueOnce({ url: 'https://lms.example.com/sso' }); // no token in it
    button(fixture, '70002')!.click();
    await settle(fixture);
    expect(text(fixture, 'sso-test-error')).toContain('did not give a sign-in link');
    expect(assign).not.toHaveBeenCalled();
    api.testToken.mockResolvedValueOnce({ url: 'http://other.example.com/sso?t=TOK%2Ben%2Fwith%3D' });
    button(fixture, '70002')!.click();
    await settle(fixture);
    expect(api.testToken).toHaveBeenLastCalledWith('page-code-1', '70002');
    expect(el(fixture, 'sso-test-error')).toBeNull();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('https://lms.example.com/sso?t=TOK%2Ben%2Fwith%3D');
  });

  it('STK-F26 SW41: while one sign-in is on its way every button is off, so two clicks do not make two sign-ins', async () => {
    api.testPeople.mockResolvedValue(list());
    let answer: (value: { url: string }) => void = () => undefined;
    api.testToken.mockReturnValue(new Promise<{ url: string }>((resolve) => (answer = resolve)));
    const fixture = await openWithCode();
    button(fixture, '70001')!.click();
    fixture.detectChanges();
    expect(PEOPLE.every((p) => button(fixture, p.number)!.disabled)).toBe(true);
    expect(button(fixture, '70001')?.textContent?.trim()).toBe('Signing in…');
    button(fixture, '70002')!.click();
    expect(api.testToken).toHaveBeenCalledTimes(1);
    answer({ url: 'https://lms.example.com/sso?t=abc' });
    await settle(fixture);
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it('STK-F27 SW41: the search asks the API and starts again at the first page; "Show more" adds the next page; nobody found says so', async () => {
    api.testPeople.mockResolvedValueOnce(list(PEOPLE.slice(0, 2), 3));
    const fixture = await openWithCode();
    expect(text(fixture, 'sso-test-count')).toBe('Showing 2 of 3');
    api.testPeople.mockResolvedValueOnce(list(PEOPLE.slice(2), 3, 2));
    el(fixture, 'sso-test-more')!.click();
    await settle(fixture);
    expect(api.testPeople).toHaveBeenLastCalledWith('page-code-1', '', 2);
    expect(text(fixture, 'sso-test-count')).toBe('Showing 3 of 3');
    expect(button(fixture, '70001')).not.toBeNull();
    expect(button(fixture, '70003')).not.toBeNull();
    api.testPeople.mockResolvedValueOnce(list([], 0));
    type(fixture, 'sso-test-search', 'nobody');
    await submit(fixture, 'sso-test-search-form');
    expect(api.testPeople).toHaveBeenLastCalledWith('page-code-1', 'nobody', 1);
    expect(text(fixture, 'sso-test-none')).toContain('No learner found');
  });

  it('STK-F28 SW43: the list uses the whole width of the page; the access code stays in the small card', async () => {
    api.testPeople.mockResolvedValue(list());
    const fixture = await open();
    const card = (fixture.nativeElement as HTMLElement).querySelector('.auth-card')!;
    expect(card.classList).not.toContain('sso-test--full');
    type(fixture, 'sso-test-code', 'page-code-1');
    await submit(fixture, 'sso-test-code-form');
    expect(card.classList).toContain('sso-test--full');
  });
});

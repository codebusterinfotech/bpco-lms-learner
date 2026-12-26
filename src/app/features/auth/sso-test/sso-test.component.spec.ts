// SW26: the SSO test page (/sso-test): a sign-in button for the test person of each designation.
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SsoApiService, SsoTestDesignation } from '../../../core/api/sso-api.service';
import { SsoTestComponent } from './sso-test.component';

describe('SW26 SSO test page (learner app)', () => {
  const api = { testDesignations: vi.fn(), testToken: vi.fn() };
  const assign = vi.fn();
  const ITEMS: SsoTestDesignation[] = [
    { id: 14, name: 'Pujya Sant', dg_name: 'પૂજ્ય સંત', person: { name: 'Test Pujya Sant', number: 'SSOTEST-14' } },
    { id: 12, name: 'Nirdeshak', dg_name: 'નિર્દેશક', person: { name: 'Test Nirdeshak', number: 'SSOTEST-12' } },
    { id: 25, name: 'Ayojak', dg_name: 'Ayojak', person: { name: 'Test Ayojak', number: 'SSOTEST-25' } },
  ];
  const refuse = (status: number, code?: string, message = 'refused') =>
    new HttpErrorResponse({ status, error: code ? { statusCode: status, code, message } : null });

  const settle = async (fixture: ComponentFixture<SsoTestComponent>) => {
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
  const el = (fixture: ComponentFixture<SsoTestComponent>, id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const text = (fixture: ComponentFixture<SsoTestComponent>, id: string) => el(fixture, id)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const button = (fixture: ComponentFixture<SsoTestComponent>, id: number) => el(fixture, `sso-test-login-${id}`) as HTMLButtonElement | null;

  beforeEach(() => {
    api.testDesignations.mockReset();
    api.testToken.mockReset();
    assign.mockReset();
    vi.stubGlobal('location', { ...window.location, origin: 'https://lms.example.com', assign });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    environment.brandName = null;
  });

  it('STK-F20 SW26: the page lists every designation in the order the API gives, with both names and a Login button each, and says it is for testing', async () => {
    environment.brandName = 'BPCO';
    api.testDesignations.mockResolvedValue({ items: ITEMS });
    const fixture = await open();
    expect(text(fixture, 'sso-test-title')).toBe('SSO test page');
    expect(text(fixture, 'sso-test-note')).toContain('For testing only');
    expect(text(fixture, 'sso-test-note')).toContain('the BPCO app');
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="sso-test-row-"]'));
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual(['sso-test-row-14', 'sso-test-row-12', 'sso-test-row-25']);
    expect(text(fixture, 'sso-test-row-14')).toContain('Pujya Sant');
    expect(text(fixture, 'sso-test-row-14')).toContain('પૂજ્ય સંત');
    expect(text(fixture, 'sso-test-row-14')).toContain('SSOTEST-14');
    // The second name is not said twice when it is the same as the first.
    expect(text(fixture, 'sso-test-row-25')?.match(/Ayojak/g)).toHaveLength(1);
    for (const d of ITEMS) {
      expect(button(fixture, d.id)?.textContent?.trim()).toBe('Login');
      expect(button(fixture, d.id)?.disabled).toBe(false);
      expect(button(fixture, d.id)?.getAttribute('aria-label')).toBe(`Login as ${d.person!.name}`);
    }
    expect(el(fixture, 'sso-test-off')).toBeNull();
    expect(el(fixture, 'sso-test-missing')).toBeNull();
  });

  it('STK-F21 SW26: a button asks the API for that designation and opens the address the client app would send the browser to, on this site', async () => {
    api.testDesignations.mockResolvedValue({ items: ITEMS });
    api.testToken.mockResolvedValue({ url: 'http://other.example.com/sso?t=TOK%2Ben%2Fwith%3D' });
    const fixture = await open();
    button(fixture, 12)!.click();
    await settle(fixture);
    expect(api.testToken).toHaveBeenCalledTimes(1);
    expect(api.testToken).toHaveBeenCalledWith(12);
    // A full page load, as from another app, and on the site the tester is on.
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('https://lms.example.com/sso?t=TOK%2Ben%2Fwith%3D');
  });

  it('STK-F22 SW26: a designation without a test person has its button off, and a note says how to make the test people', async () => {
    api.testDesignations.mockResolvedValue({ items: [...ITEMS, { id: 40, name: 'Sah-Nirixak', dg_name: 'Sah-Nirixak', person: null }] });
    const fixture = await open();
    expect(button(fixture, 40)?.disabled).toBe(true);
    expect(text(fixture, 'sso-test-row-40')).toContain('No test person yet');
    expect(text(fixture, 'sso-test-missing')).toContain('npm run sso:test-people');
    button(fixture, 40)!.click();
    await settle(fixture);
    expect(api.testToken).not.toHaveBeenCalled();
    expect(button(fixture, 14)?.disabled).toBe(false);
  });

  it('STK-F23 SW26: with the page switched off on the API it says so and how to switch it on, and shows no buttons', async () => {
    api.testDesignations.mockRejectedValue(refuse(404, 'RESOURCE_NOT_FOUND'));
    const fixture = await open();
    expect(text(fixture, 'sso-test-off')).toContain('switched off');
    expect(text(fixture, 'sso-test-off')).toContain('SSO_TEST_PAGE=true');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="sso-test-login-"]')).toHaveLength(0);
    expect(el(fixture, 'sso-test-failed')).toBeNull();
  });

  it('STK-F24 SW26: a list that cannot be loaded shows a message and "Try again" loads it', async () => {
    api.testDesignations.mockRejectedValueOnce(refuse(0));
    const fixture = await open();
    expect(text(fixture, 'sso-test-failed')).toContain('could not be loaded');
    expect(el(fixture, 'sso-test-off')).toBeNull();
    api.testDesignations.mockResolvedValue({ items: ITEMS });
    el(fixture, 'sso-test-retry')!.click();
    await settle(fixture);
    expect(el(fixture, 'sso-test-failed')).toBeNull();
    expect(button(fixture, 14)).not.toBeNull();
  });

  it('STK-F25 SW26: a refused button shows what the API said, goes nowhere, and the buttons work again', async () => {
    api.testDesignations.mockResolvedValue({ items: ITEMS });
    api.testToken.mockRejectedValueOnce(refuse(404, 'SSO_TEST_PERSON_NOT_FOUND', 'This designation has no test person yet.'));
    const fixture = await open();
    button(fixture, 14)!.click();
    await settle(fixture);
    expect(assign).not.toHaveBeenCalled();
    expect(text(fixture, 'sso-test-error')).toContain('This designation has no test person yet.');
    expect(el(fixture, 'sso-test-error')?.getAttribute('role')).toBe('alert');
    expect(button(fixture, 14)?.disabled).toBe(false);
    // An answer without a token is refused too.
    api.testToken.mockResolvedValueOnce({ url: 'https://lms.example.com/sso' });
    button(fixture, 14)!.click();
    await settle(fixture);
    expect(assign).not.toHaveBeenCalled();
    expect(text(fixture, 'sso-test-error')).toContain('did not give a sign-in link');
    // The next try works and the old message goes.
    api.testToken.mockResolvedValueOnce({ url: 'https://lms.example.com/sso?t=abc' });
    button(fixture, 14)!.click();
    await settle(fixture);
    expect(el(fixture, 'sso-test-error')).toBeNull();
    expect(assign).toHaveBeenCalledWith('https://lms.example.com/sso?t=abc');
  });

  it('STK-F26 SW26: while one sign-in is on its way every button is off, so two clicks do not make two sign-ins', async () => {
    api.testDesignations.mockResolvedValue({ items: ITEMS });
    let answer: (value: { url: string }) => void = () => undefined;
    api.testToken.mockReturnValue(new Promise<{ url: string }>((resolve) => (answer = resolve)));
    const fixture = await open();
    button(fixture, 14)!.click();
    fixture.detectChanges();
    expect(ITEMS.every((d) => button(fixture, d.id)!.disabled)).toBe(true);
    expect(button(fixture, 14)?.textContent?.trim()).toBe('Signing in…');
    button(fixture, 12)!.click();
    button(fixture, 14)!.click();
    expect(api.testToken).toHaveBeenCalledTimes(1);
    answer({ url: 'https://lms.example.com/sso?t=abc' });
    await settle(fixture);
    expect(assign).toHaveBeenCalledTimes(1);
  });
});

// SW17: "Change Password" in the account menu, for a person who has a password.
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterLink, RouterOutlet } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { LearnerApiClient } from '../../features/learn/data/learner-api.client';
import { AppShellComponent } from './app-shell.component';
import { NavIconComponent } from './nav-icon.component';

describe('SW17 "Change Password" in the account menu (learner app)', () => {
  const openMenu = async (roles: string[], sso: boolean, employeeId: string | null = null, team?: boolean): Promise<HTMLElement> => {
    environment.ssoOnly = sso;
    const user = { id: 'u1', name: 'Asha Patel', email: 'asha@example.com', roles };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(user),
            me: signal({ user: { ...user, employeeId }, tenant: { name: 'BPCO' } }),
            unreadNotificationCount: signal(0),
            myWorkspaces: async () => [],
          },
        },
        {
          provide: LearnerApiClient,
          useValue: {
            getNav: async () => ({ show_certificates: false, show_team: team }),
            getMyCourses: async () => ({ pagination: { total: 0 } }),
          },
        },
      ],
    });
    // The bell loads its own data; the menu is what this test is about.
    TestBed.overrideComponent(AppShellComponent, {
      set: { imports: [NgTemplateOutlet, RouterLink, RouterOutlet, NavIconComponent], schemas: [NO_ERRORS_SCHEMA] },
    });
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    page.querySelector<HTMLButtonElement>('button.user-pill')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return page;
  };
  const items = (page: HTMLElement) =>
    Array.from(page.querySelectorAll('.menu [role="menuitem"]')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());

  afterEach(() => {
    environment.ssoOnly = false;
    environment.profileNumberLabel = null;
  });

  it('TM-F06 SW52, SW71: "Karyakar" and "Report" are in both menus only for a person with somebody below', async () => {
    const links = (page: HTMLElement) => Array.from(page.querySelectorAll('.side-nav a, .bottom-nav a')).map((a) => a.textContent!.trim());
    expect(links(await openMenu(['learner'], true, null, true))).toEqual(expect.arrayContaining(['Karyakar', 'Report']));
    TestBed.resetTestingModule();
    expect(links(await openMenu(['learner'], true)).join()).not.toMatch(/Karyakar|Report/);
  });

  it('PRF-F07 SW42: with the number setting on, the menu shows the karyakar number and not the email; a person without a number has only the name', async () => {
    environment.profileNumberLabel = 'Karyakar number';
    const head = (await openMenu(['learner'], true, '70001')).querySelector('.menu-head')!;
    expect(head.textContent).toContain('Asha Patel');
    expect(head.querySelector('[data-testid="menu-number"]')?.textContent?.trim()).toBe('Karyakar number: 70001');
    expect(head.textContent).not.toContain('@');
    TestBed.resetTestingModule();
    const none = (await openMenu(['learner'], true, null)).querySelector('.menu-head')!;
    expect(none.textContent?.trim()).toBe('Asha Patel');
  });

  it('PRF-F08 SW42: without the setting the menu shows the email, as in the normal product', async () => {
    const head = (await openMenu(['learner'], false, '70001')).querySelector('.menu-head')!;
    expect(head.textContent).toContain('asha@example.com');
    expect(head.querySelector('[data-testid="menu-number"]')).toBeNull();
  });

  it('SSO-F43 SW17: without the setting the menu has "Change Password"', async () => {
    expect(items(await openMenu(['learner'], false))).toContain('Change Password');
  });

  it('SSO-F44 SW17: with the setting on, a learner has no "Change Password" in the menu, but keeps "My Profile" and sign out', async () => {
    const list = items(await openMenu(['learner'], true));
    expect(list).toContain('My Profile');
    expect(list).not.toContain('Change Password');
    expect(list.length).toBe(2);
  });

  it('SSO-F45 SW17: with the setting on, an instructor keeps "Change Password"', async () => {
    expect(items(await openMenu(['learner', 'instructor'], true))).toContain('Change Password');
  });
});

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
  const openMenu = async (roles: string[], sso: boolean): Promise<HTMLElement> => {
    environment.ssoOnly = sso;
    const user = { id: 'u1', name: 'Asha Patel', email: 'asha@example.com', roles };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(user),
            me: signal({ user, tenant: { name: 'BPCO' } }),
            unreadNotificationCount: signal(0),
            myWorkspaces: async () => [],
          },
        },
        {
          provide: LearnerApiClient,
          useValue: {
            getNav: async () => ({ show_certificates: false }),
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
    return page;
  };
  const items = (page: HTMLElement) =>
    Array.from(page.querySelectorAll('.menu [role="menuitem"]')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());

  afterEach(() => {
    environment.ssoOnly = false;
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

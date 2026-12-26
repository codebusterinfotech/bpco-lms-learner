// SW17: "Change password" on the profile page, for a person who has a password.
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { ProfileComponent } from './profile.component';

describe('SW17 "Change password" on the profile page (learner app)', () => {
  const person = (roles: string[]) => ({
    id: 'u1',
    name: 'Asha Patel',
    email: 'asha@example.com',
    mobile: null,
    employeeId: null,
    designation: null,
    department: null,
    roles,
    status: 'active',
    avatarUrl: null,
    createdAt: null,
  });

  const open = (roles: string[], sso: boolean): HTMLElement => {
    environment.ssoOnly = sso;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AuthService, useValue: { me: () => ({ user: person(roles) }), myWorkspaces: async () => [] } },
      ],
    });
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const rows = (page: HTMLElement) => page.querySelectorAll('[data-testid^="profile-change-password"]').length;

  afterEach(() => {
    environment.ssoOnly = false;
  });

  it('SSO-F40 SW17: without the setting the profile page has its two "Change password" rows (desktop and phone)', () => {
    const page = open(['learner'], false);
    expect(page.querySelector<HTMLInputElement>('input[formcontrolname="name"]')?.value).toBe('Asha Patel');
    expect(rows(page)).toBe(2);
  });

  it('SSO-F41 SW17: with the setting on, a learner sees no "Change password" row', () => {
    const page = open(['learner'], true);
    expect(page.textContent).toContain('asha@example.com');
    expect(rows(page)).toBe(0);
    expect(page.textContent).not.toContain('Change password');
  });

  it('SSO-F42 SW17: with the setting on, a manager still has both rows', () => {
    expect(rows(open(['learner', 'manager'], true))).toBe(2);
  });
});

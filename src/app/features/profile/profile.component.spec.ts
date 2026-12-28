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

describe('SW32 view-only profile page without the Certificates card (learner app)', () => {
  const open = (viewOnly: boolean, hideCertificates: boolean, mobile: string | null = '+91 98765 43210'): HTMLElement => {
    environment.profileViewOnly = viewOnly;
    environment.profileHideCertificates = hideCertificates;
    const user = {
      id: 'u1',
      name: 'Asha Patel',
      email: 'asha@example.com',
      mobile,
      employeeId: '1234',
      designation: 'Karyakar',
      department: null,
      roles: ['learner'],
      status: 'active',
      avatarUrl: null,
      createdAt: null,
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AuthService, useValue: { me: () => ({ user }), myWorkspaces: async () => [] } },
      ],
    });
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const certificates = (page: HTMLElement) => page.querySelectorAll('a[href="/profile/certificates"]').length;
  const value = (page: HTMLElement, id: string) => page.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();

  afterEach(() => {
    environment.profileViewOnly = false;
    environment.profileHideCertificates = false;
    environment.profileNumberLabel = null;
  });

  it('PRF-F01 SW32: without the settings a person can still edit, save and open Certificates', () => {
    const page = open(false, false);
    expect(page.querySelectorAll('input').length).toBe(2);
    expect(page.textContent).toContain('Save changes');
    expect(certificates(page)).toBe(1);
  });

  it('PRF-F02 SW32: view only shows every detail as text, with nothing to type in, save or cancel', () => {
    const page = open(true, false);
    expect(page.querySelectorAll('input, textarea, select').length).toBe(0);
    expect(page.querySelector('button[type="submit"]')).toBeNull();
    expect(page.textContent).not.toContain('Save changes');
    expect(page.textContent).not.toContain('Cancel');
    expect(value(page, 'profile-name')).toBe('Asha Patel');
    expect(value(page, 'profile-mobile')).toBe('+91 98765 43210');
    for (const text of ['asha@example.com', '1234', 'Karyakar', 'managed by your admin']) {
      expect(page.textContent).toContain(text);
    }
  });

  it('PRF-F03 SW32: view only shows a dash for a person without a mobile number', () => {
    expect(value(open(true, false, null), 'profile-mobile')).toBe('—');
  });

  it('PRF-F05 SW38: the number has the client\'s name and stands in place of Email and Employee ID', () => {
    environment.profileNumberLabel = 'Karyakar number';
    const page = open(true, true);
    expect(value(page, 'profile-number')).toBe('1234');
    expect(page.textContent).toContain('Karyakar number');
    expect(page.textContent).not.toContain('Employee ID');
    expect(page.textContent).not.toContain('Email');
    expect(page.textContent).not.toContain('asha@example.com');
    expect(page.textContent).toContain('Designation');
  });

  it('PRF-F06 SW38: without the setting Email and Employee ID show', () => {
    const page = open(true, true);
    expect(page.textContent).toContain('asha@example.com');
    expect(page.textContent).toContain('Employee ID');
    expect(value(page, 'profile-number')).toBeUndefined();
  });

  it('PRF-F04 SW32: the Certificates card is hidden with its setting on', () => {
    const page = open(false, true);
    expect(certificates(page)).toBe(0);
    expect(page.textContent).not.toContain('Certificates');
    expect(page.textContent).not.toContain('My content');
  });
});

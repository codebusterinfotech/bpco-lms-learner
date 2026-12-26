// SW17: an invite accepted by a person who comes in through the client's app.
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { InvitesService } from '../../core/invites/invites.service';
import { ThemeService } from '../../core/tenant/theme.service';
import { AcceptInviteComponent } from './accept-invite.component';

describe('SW17 accept invite with SSO on (learner app)', () => {
  const navigate = vi.fn(async () => true);
  const toast = { add: vi.fn() };
  const invites = { preview: vi.fn(), accept: vi.fn() };

  /** Opens the page for a new person, types a good password twice and sends the form. */
  const accept = (refusal: { status: number; code: string }) => {
    invites.preview.mockReturnValue(
      of({
        invite: {
          email: 'asha@example.com',
          userName: 'Asha Patel',
          expiresAt: '2099-01-01T00:00:00.000Z',
          invitedBy: { name: 'Admin' },
          rolesToAssign: ['learner'],
          existingAccount: false,
        },
        tenant: { name: 'BPCO', subdomain: 'bpco', primaryColor: null },
      }),
    );
    invites.accept.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: refusal.status, error: { statusCode: refusal.status, code: refusal.code } })),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        // After the router's own providers, so the page reads this address.
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'invite-1' }) } } },
        { provide: InvitesService, useValue: invites },
        { provide: AuthService, useValue: { currentUser: signal(null), logout: vi.fn() } },
        { provide: ThemeService, useValue: { applyTenantBrand: vi.fn() } },
        { provide: MessageService, useValue: toast },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
    const fixture = TestBed.createComponent(AcceptInviteComponent);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    (page as unknown as { form: { setValue(v: { password: string; confirm: string }): void } }).form.setValue({
      password: 'Welcome12345',
      confirm: 'Welcome12345',
    });
    TestBed.tick();
    page.onSubmit();
  };

  beforeEach(() => {
    navigate.mockClear();
    toast.add.mockClear();
  });

  it('SSO-F50 SW17: a learner whose invite is accepted with SSO on is sent to the signed-out page, with no error toast', () => {
    accept({ status: 403, code: 'AUTH_SSO_REQUIRED' });
    expect(invites.accept).toHaveBeenCalledWith('invite-1', 'Welcome12345');
    expect(navigate).toHaveBeenCalledWith(['/signed-out'], { replaceUrl: true });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it('SSO-F51 SW17: any other refusal still shows the "Unable to accept invite" toast and stays on the page', () => {
    accept({ status: 500, code: 'INTERNAL_ERROR' });
    expect(toast.add).toHaveBeenCalledTimes(1);
    expect(toast.add.mock.calls[0][0].summary).toBe('Unable to accept invite. Please try again.');
    expect(navigate).not.toHaveBeenCalled();
  });
});

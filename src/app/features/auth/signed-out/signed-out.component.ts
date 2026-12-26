// src/app/features/auth/signed-out/signed-out.component.ts
import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { adminAppUrl } from '../../../core/auth/auth.guard';
import { AuthService } from '../../../core/auth/auth.service';
import { signedOutReason, ssoLoginUrl } from '../../../core/auth/sso';
import { brandName } from '../../../core/brand/brand';

/**
 * "/signed-out" (SW17, client copy): what a person without a session sees when the site has
 * no sign-in page of its own. It says where to sign in (the client's app), shows why they
 * landed here when the address says so (?reason=), and gives the people who do have a
 * password (admin, manager, instructor) the way to the admin sign-in page.
 */
@Component({
  selector: 'app-signed-out',
  template: `
    <div class="auth-card">
      <div class="status-icon signed-out__icon" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" /></svg>
      </div>
      <h1 class="page-title" data-testid="signed-out-title">Sign in from {{ app }}</h1>
      @if (notice; as text) {
        <p class="signed-out__notice" role="alert" data-testid="signed-out-notice">{{ text }}</p>
      }
      <p class="page-body" data-testid="signed-out-body">
        This site has no sign-in page of its own. Sign in to {{ app }} and open the LMS from there. You are then signed in here without a password.
      </p>
      @if (appUrl; as url) {
        <a class="btn-primary btn-primary--link" [href]="url" data-testid="signed-out-app-link">Go to {{ app }}</a>
      }
      <p class="signed-out__admin">
        Admin, manager or instructor?
        <a class="auth-link" [href]="adminLoginUrl" data-testid="signed-out-admin-link">Sign in to the admin site</a>
      </p>
    </div>
  `,
  styles: [
    `
      .signed-out__icon {
        background: var(--color-accent-soft);
        color: var(--color-accent);
      }
      .signed-out__notice {
        margin: 0 0 1rem;
        padding: 0.75rem 1rem;
        border-radius: var(--radius-md);
        background: var(--color-warning-soft);
        color: var(--color-text);
        font-size: 0.875rem;
        line-height: 1.5;
        text-align: left;
      }
      .signed-out__admin {
        margin: 1.5rem 0 0;
        font-size: 0.8125rem;
        color: var(--color-text-muted);
      }
    `,
  ],
})
export class SignedOutComponent {
  private readonly reason = signedOutReason(inject(ActivatedRoute).snapshot.queryParamMap.get('reason'));

  /** "the BPCO app", or a neutral name when the build has no client name. */
  protected readonly app = brandName() ? `the ${brandName()} app` : "your organisation's app";
  protected readonly appUrl = ssoLoginUrl();
  protected readonly adminLoginUrl = `${adminAppUrl()}login`;

  protected readonly notice: string | null = this.noticeFor();

  constructor() {
    // A sign-in was just refused in this browser. A session that is still open here may be
    // another person's (shared computer), so it ends: the refused person must not land in it.
    const auth = inject(AuthService);
    if (this.reason && auth.isAuthenticated) void auth.logout();
  }

  private noticeFor(): string | null {
    switch (this.reason) {
      case 'link':
        return `That sign-in link has ended or was used already. Open the LMS again from ${this.app}.`;
      case 'blocked':
        return 'Your account is switched off on this site. Please contact your LMS admin.';
      case 'no-access':
        return 'You do not have access to this site yet. Please ask your LMS admin to add you.';
      case 'admin':
        return 'This account signs in on the admin site with its own password.';
      case 'later': // SW26
        return `Too many sign-in tries from this network. Wait a few minutes, then open the LMS again from ${this.app}.`;
      default:
        return null;
    }
  }
}

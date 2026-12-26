// src/app/features/auth/callback/auth-callback.component.ts
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { apiError } from '../../../core/api/api-error';
import { isTwoFactorChallenge } from '../../../core/auth/auth.models';
import { navigateAfterLogin } from '../../../core/auth/post-login';
import { SIGNED_OUT_PATH, type SignedOutReason, signedOutReasonFor, ssoOnly } from '../../../core/auth/sso';

/**
 * Auth callback (Flow 6). Lands on {tenant}.elevityhub.com/auth/callback?exchange=<token>
 * after a central login or workspace pick. Immediately POSTs the exchange token to set
 * the tenant session cookies, then navigates to the redirect target.
 *
 * The exchange token has a 30s, single-use TTL — so /auth/exchange is the FIRST thing
 * ngOnInit does (no lazy-loads, no entry animation). The UI is intentionally minimal:
 * a tenant pill + spinner. The user is here for well under a second.
 *
 * Pre-auth we know the subdomain but not the tenant's real display name/logo (those load
 * from /me post-exchange), so the pill uses a name/initial derived from the subdomain.
 *
 * SW17: with SSO on (client copy) this page is the way in: the client's app sends the person
 * here with a one-time code. A code that does not work ends on "/signed-out" with the reason,
 * because there is no sign-in page to go back to.
 */
@Component({
  selector: 'app-auth-callback',
  imports: [],
  template: `
    <div class="auth-card auth-card--center">
      <div class="tenant-pill">
        <div class="tenant-logo-sm">{{ tenantInitial }}</div>
        <div class="tenant-name-sm">{{ tenantName }}</div>
      </div>
      <div class="spinner-wrapper">
        <div class="spinner" role="status" aria-label="Signing you in"></div>
      </div>
      <h1 class="status-title">Signing you in…</h1>
      <p class="status-body">Just a moment while we set up your session.</p>
    </div>
  `,
})
export class AuthCallbackComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly toast = inject(MessageService);

  // Derived tenant identity (subdomain only; real brand loads post-auth via /me).
  private readonly sub = this.tenantContext.subdomain ?? '';
  protected readonly tenantName = this.sub
    ? this.sub.charAt(0).toUpperCase() + this.sub.slice(1)
    : 'Your workspace';
  protected readonly tenantInitial = this.sub
    ? this.sub.charAt(0).toUpperCase()
    : '?';

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('exchange');
    const sso = ssoOnly();
    if (!token) {
      if (sso) this.router.navigate([this.authService.isAuthenticated ? '/' : SIGNED_OUT_PATH], { replaceUrl: true });
      else this.router.navigate(['/login']);
      return;
    }

    try {
      // Sets currentUser + applies the tenant brand; cookies land on this origin.
      const res = await this.authService.exchange(token);
      if (isTwoFactorChallenge(res)) {
        // SW17: the code step lives on the sign-in page, which SSO has not; such an account uses the admin sign-in.
        if (sso) return this.signedOut('admin');
        // 2FA on: finish on the login page's code step (DEC-24).
        this.router.navigate(['/login'], { queryParams: { twofa: res.challengeToken }, replaceUrl: true });
        return;
      }
      // replace → the consumed ?exchange callback URL never lands in history.
      navigateAfterLogin(res, this.router, true);
    } catch (err) {
      const e = apiError(err);
      if (sso) return this.signedOut(signedOutReasonFor(e.code));
      if (e.code === 'AUTH_ACCOUNT_LOCKED') {
        this.toast.add({
          severity: 'error',
          summary: 'Account locked',
          detail: 'Your account is locked. Contact your administrator.',
          life: 4000,
        });
        this.router.navigate(['/login']);
      } else if (e.code === 'VALIDATION_FAILED') {
        // Tampered/malformed exchange token (400 VALIDATION_FAILED): this is not a
        // recoverable central session, so keep them on this origin — brief toast +
        // local /login (same-origin), same treatment as the locked branch.
        this.toast.add({
          severity: 'error',
          summary: 'Sign-in failed',
          detail: 'That sign-in link is invalid. Please log in again.',
          life: 3000,
        });
        this.router.navigate(['/login']);
      } else {
        // Token expired/invalid (or any other failure): they came from central,
        // so send them back to central login (cross-origin → full-page nav).
        this.toast.add({
          severity: 'error',
          summary: 'Sign-in expired',
          detail: 'Please log in again.',
          life: 3000,
        });
        // Delay the cross-origin full-page nav briefly so the toast can render
        // before the page unloads — otherwise the redirect fires synchronously
        // and the user never sees the "Sign-in expired" message.
        setTimeout(() => {
          window.location.href = this.tenantContext.buildCentralUrl('/login');
        }, 1200);
      }
    }
  }

  /** SW17: the code did not sign the person in; the signed-out page says why. */
  private signedOut(reason: SignedOutReason): void {
    this.router.navigate([SIGNED_OUT_PATH], { queryParams: { reason }, replaceUrl: true });
  }
}

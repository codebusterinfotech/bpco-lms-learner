// src/app/features/auth/sso/sso-entry.component.ts
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { apiError } from '../../../core/api/api-error';
import { SsoApiService } from '../../../core/api/sso-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { SIGNED_OUT_PATH, type SignedOutReason, addressParam, signedOutReasonFor } from '../../../core/auth/sso';
import { brandName } from '../../../core/brand/brand';

/**
 * "/sso?t=<token>" (SW26, client copy): where the client's app sends a person's browser, the
 * same way it sends them to its other apps. The token is the client's own (encrypted, good
 * for two minutes); this page hands it to the API and gets a one-time code back, which the
 * sign-in callback page redeems as for every other way in.
 *
 * The person is here for well under a second, so the page is only a spinner. Both moves
 * replace the address: the token never stays in the browser's history. A token that does
 * not work ends on "/signed-out" with the reason, because the site has no sign-in page.
 */
@Component({
  selector: 'app-sso-entry',
  template: `
    <div class="auth-card auth-card--center">
      <div class="spinner-wrapper">
        <div class="spinner" role="status" aria-label="Signing you in"></div>
      </div>
      <h1 class="status-title">Signing you in…</h1>
      <p class="status-body">Just a moment while we check your sign-in from {{ app }}.</p>
    </div>
  `,
})
export class SsoEntryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(SsoApiService);

  protected readonly app = brandName() ? `the ${brandName()} app` : "your organisation's app";

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('t') ?? '';
    if (!token.trim()) {
      await this.router.navigate([this.auth.isAuthenticated ? '/' : SIGNED_OUT_PATH], { replaceUrl: true });
      return;
    }
    try {
      // Only the code is taken from the answer, so the person stays on the site they are on.
      const code = addressParam((await this.api.token(token))?.url, 'exchange');
      if (!code) return this.signedOut('link');
      await this.router.navigate(['/auth/callback'], { queryParams: { exchange: code }, replaceUrl: true });
    } catch (err) {
      this.signedOut(signedOutReasonFor(apiError(err).code));
    }
  }

  private signedOut(reason: SignedOutReason): void {
    void this.router.navigate([SIGNED_OUT_PATH], { queryParams: { reason }, replaceUrl: true });
  }
}

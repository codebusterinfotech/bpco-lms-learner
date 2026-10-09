// src/app/features/auth/two-factor/two-factor-reset-cancel.component.ts
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { apiError } from '../../../core/api/api-error';
import { twoFactorErrorMessage } from '../../../core/auth/auth-errors';

/**
 * Landing page of the "Not you? Cancel" link in the 2FA-reset email (DEC-24).
 * Cancels the scheduled reset; no sign-in needed (the token proves the inbox).
 */
@Component({
  selector: 'app-two-factor-reset-cancel',
  imports: [RouterLink],
  template: `
    <div class="auth-card auth-card--center">
      @switch (state()) {
        @case ('working') {
          <div class="spinner-wrapper"><div class="spinner" role="status" aria-label="Cancelling"></div></div>
          <h1 class="status-title">Cancelling the reset…</h1>
        }
        @case ('done') {
          <div class="status-icon status-icon--success" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h1 class="status-title">Reset cancelled</h1>
          <p class="status-body">Two-factor stays on for your login. If you didn't start this reset, change your password now.</p>
        }
        @case ('error') {
          <h1 class="status-title">This link can't be used</h1>
          <p class="status-body">{{ message() }}</p>
        }
      }
      <div class="form-meta">
        <a class="auth-link" routerLink="/login">Go to sign in</a>
      </div>
    </div>
  `,
})
export class TwoFactorResetCancelComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);

  protected readonly state = signal<'working' | 'done' | 'error'>('working');
  protected readonly message = signal('');

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.message.set('The link is missing its code. Open it again from the email.');
      this.state.set('error');
      return;
    }
    try {
      await this.auth.cancelTwoFactorReset(token);
      this.state.set('done');
    } catch (err) {
      this.message.set(twoFactorErrorMessage(apiError(err)));
      this.state.set('error');
    }
  }
}

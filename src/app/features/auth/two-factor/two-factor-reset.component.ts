// src/app/features/auth/two-factor/two-factor-reset.component.ts
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { apiError } from '../../../core/api/api-error';
import { twoFactorErrorMessage } from '../../../core/auth/auth-errors';
import * as dates from '../../../shared/format/dates';

type Step = 'details' | 'code' | 'scheduled';

/**
 * Self-serve 2FA reset for someone who lost their phone AND their backup codes
 * (DEC-24). Step 1: email + password → a code is emailed. Step 2: the code →
 * 2FA is removed after the waiting period; the person gets a cancel link and
 * their workspace admins are told. Fully self-serve, no support needed.
 */
@Component({
  selector: 'app-two-factor-reset',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-card">
      @if (error(); as msg) {
        <div class="auth-alert" role="alert">
          <span class="auth-alert-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </span>
          <div class="auth-alert-text">{{ msg }}</div>
        </div>
      }

      @switch (step()) {
        @case ('details') {
          <h1 class="page-title">Lost your phone?</h1>
          <p class="page-subtitle">
            If you lost your authenticator app and your backup codes, you can remove two-factor
            from your login. For your safety it takes effect after a waiting period, and we email
            you a link to cancel it.
          </p>
          <form [formGroup]="details" (ngSubmit)="onRequest()">
            <div class="form-group">
              <label class="form-label" for="r-email">Email address</label>
              <input class="form-input" id="r-email" type="email" formControlName="email" autocomplete="email" />
            </div>
            <div class="form-group">
              <label class="form-label" for="r-password">Password</label>
              <input class="form-input" id="r-password" type="password" formControlName="password" autocomplete="current-password" />
            </div>
            <button type="submit" class="btn-primary" [disabled]="busy() || details.invalid">
              @if (busy()) { <span class="btn-spinner"></span> Sending… } @else { Email me a code }
            </button>
          </form>
        }
        @case ('code') {
          <h1 class="page-title">Check your email</h1>
          <p class="page-subtitle">
            If your details were correct, we sent a 6-digit code to <strong>{{ details.controls.email.value }}</strong>.
          </p>
          <form [formGroup]="codeForm" (ngSubmit)="onConfirm()">
            <div class="form-group">
              <label class="form-label" for="r-code">Code from the email</label>
              <input class="form-input" id="r-code" formControlName="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" />
            </div>
            <button type="submit" class="btn-primary" [disabled]="busy() || codeForm.invalid">
              @if (busy()) { <span class="btn-spinner"></span> Confirming… } @else { Remove two-factor }
            </button>
          </form>
        }
        @case ('scheduled') {
          <div class="status-icon status-icon--info" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <h1 class="page-title">Two-factor will be removed</h1>
          <p class="page-subtitle">
            Two-factor will be removed from your login on <strong>{{ resetAtLabel() }}</strong>.
            After that you can sign in with your password and set it up again on your new phone.
          </p>
          <p class="page-subtitle">If you didn't ask for this, use the cancel link in the email and change your password.</p>
        }
      }

      <div class="form-meta">
        <a class="auth-link" routerLink="/login">Back to sign in</a>
      </div>
    </div>
  `,
})
export class TwoFactorResetComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  protected readonly step = signal<Step>('details');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly resetAtLabel = signal('');

  protected readonly details = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  protected readonly codeForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*\d{6}\s*$/)]],
  });

  protected async onRequest(): Promise<void> {
    if (this.details.invalid || this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    try {
      const { email, password } = this.details.getRawValue();
      await this.auth.requestTwoFactorReset(email, password);
      this.step.set('code');
    } catch (err) {
      this.error.set(twoFactorErrorMessage(apiError(err)));
    } finally {
      this.busy.set(false);
    }
  }

  protected async onConfirm(): Promise<void> {
    if (this.codeForm.invalid || this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    try {
      const { resetAt } = await this.auth.confirmTwoFactorReset(
        this.details.controls.email.value,
        this.codeForm.controls.code.value,
      );
      this.resetAtLabel.set(
        dates.formatDateTime(resetAt), // LF44
      );
      this.step.set('scheduled');
    } catch (err) {
      this.error.set(twoFactorErrorMessage(apiError(err)));
    } finally {
      this.busy.set(false);
    }
  }
}

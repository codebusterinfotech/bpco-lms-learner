// src/app/features/auth/two-factor/two-factor-step.component.ts
import { Component, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { apiError } from '../../../core/api/api-error';
import { twoFactorErrorMessage } from '../../../core/auth/auth-errors';
import type { LoginResponse } from '../../../core/auth/auth.models';

/**
 * Second step of sign-in when the person has 2FA on (DEC-24). Used after the
 * password form, after central login (exchange) and after Google. Takes a
 * 6-digit authenticator code or a backup code, with an optional "trust this
 * device" (skips the code on this browser for this workspace for 30 days).
 */
@Component({
  selector: 'app-two-factor-step',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    @if (error(); as msg) {
      <div class="auth-alert" role="alert">
        <span class="auth-alert-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </span>
        <div class="auth-alert-text">{{ msg }}</div>
      </div>
    }

    <div class="tenant-header">
      <h1 class="tenant-title">Two-factor authentication</h1>
      <p class="tenant-subtitle">Enter the 6-digit code from your authenticator app, or one of your backup codes.</p>
    </div>

    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <div class="form-group">
        <label class="form-label" for="tfa-code">Code</label>
        <div class="form-input-wrapper">
          <input
            #codeInput
            class="form-input"
            id="tfa-code"
            formControlName="code"
            inputmode="text"
            autocomplete="one-time-code"
            placeholder="123456"
            maxlength="20"
          />
        </div>
      </div>

      <label class="tfa-trust">
        <input type="checkbox" formControlName="trustDevice" />
        <span>Trust this device for 30 days</span>
      </label>

      <button type="submit" class="btn-primary" [disabled]="submitting() || form.invalid">
        @if (submitting()) {
          <span class="btn-spinner"></span> Verifying…
        } @else {
          Verify
        }
      </button>
    </form>

    <div class="form-meta tfa-links">
      <a class="auth-link" routerLink="/2fa-reset">Lost your phone and backup codes?</a>
      <button type="button" class="auth-link tfa-back" (click)="cancelled.emit(null)">Use a different account</button>
    </div>
  `,
  styles: [
    `
      .tfa-trust {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin: 0 0 1.25rem;
        font-size: 0.875rem;
        color: var(--color-text-muted);
        cursor: pointer;
      }
      .tfa-links {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        margin-top: 1.25rem;
        flex-wrap: wrap;
      }
      .tfa-back {
        background: none;
        border: 0;
        padding: 0;
        cursor: pointer;
        font: inherit;
      }
    `,
  ],
})
export class TwoFactorStepComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  /** Challenge token from login / exchange / Google (?twofa=). */
  readonly challengeToken = input.required<string>();
  /** Emitted with the session once the code is accepted. */
  readonly verified = output<LoginResponse>();
  /** Back to the password form, with a message to show there (expired attempt) or null. */
  readonly cancelled = output<string | null>();

  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  protected readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(6)]],
    trustDevice: false,
  });
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.codeInput()?.nativeElement.focus());
  }

  protected async onSubmit(): Promise<void> {
    if (this.form.invalid || this.submitting()) return;
    this.error.set(null);
    this.submitting.set(true);
    const { code, trustDevice } = this.form.getRawValue();
    try {
      const res = await this.auth.verifyTwoFactor(this.challengeToken(), code, trustDevice);
      this.verified.emit(res);
    } catch (err) {
      const e = apiError(err);
      this.submitting.set(false);
      this.error.set(twoFactorErrorMessage(e));
      if (e.code === 'AUTH_2FA_CHALLENGE_INVALID') {
        this.cancelled.emit(this.error());
        return;
      }
      this.form.controls.code.setValue('');
      setTimeout(() => this.codeInput()?.nativeElement.focus(), 0);
    }
  }
}

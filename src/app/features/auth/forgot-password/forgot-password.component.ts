// src/app/features/auth/forgot-password/forgot-password.component.ts
import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { apiError } from '../../../core/api/api-error';
import { brandIcon, brandName } from '../../../core/brand/brand';

/**
 * OP95: the email field used the `autofocus` attribute, which the browser honours only once per
 * page load (opened directly or from the sign-in link: focused; back then forward: not focused).
 * The same rule is kept here in code, so the screen behaves exactly as before.
 */
let emailFocusUsed = false;

/**
 * Forgot-password screen (Flow 7 / api-spec.md §12). Works on BOTH origins:
 *   - Tenant subdomain → compact tenant-pill header (name/initial derived from
 *     the subdomain, since brand/logo only load post-auth via /me).
 *   - Central (elevityhub.com) → Elevity brand-mark hero.
 *
 * Two states in one component: 'form' (enter email) and 'sent' (success). The
 * backend always returns 200 regardless of whether the email exists
 * (anti-enumeration), so a successful call just flips to the success state.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-card">
      @if (isCentral) {
        <div class="brand-pill">
          <img class="brand-pill-mark" [src]="icon" alt="" width="24" height="24">
          <div class="brand-name">@if (clientName) { {{ clientName }} } @else {Elevity<span class="brand-hub">Hub</span>}</div>
        </div>
      } @else {
        <div class="tenant-pill">
          <div class="tenant-logo-sm">{{ tenantInitial }}</div>
          <div class="tenant-name-sm">{{ tenantName }}</div>
        </div>
      }

      @if (state() === 'form') {
        <h1 class="page-title">Forgot your password?</h1>
        <p class="page-subtitle">
          Enter the email address associated with your account and we'll send you
          a link to reset your password.
        </p>

        @if (formError()) {
          <div class="auth-alert" role="alert">
            <span class="auth-alert-icon">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </span>
            <span class="auth-alert-text">{{ formError() }}</span>
            <button
              type="button"
              class="auth-alert-close"
              aria-label="Dismiss"
              (click)="formError.set(null)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
          <div class="form-group">
            <label class="form-label" for="email">Email address</label>
            <div class="form-input-wrapper">
              <input
                class="form-input"
                [class.is-invalid]="showEmailError()"
                type="email"
                id="email"
                formControlName="email"
                placeholder="you@company.com"
                autocomplete="email"
                inputmode="email"
                [attr.aria-invalid]="showEmailError()"
                [attr.aria-describedby]="showEmailError() ? 'email-error' : null"
                #emailInput
              />
            </div>
            @if (showEmailError()) {
              <p class="field-error" id="email-error" role="alert">
                {{ emailErrorText() }}
              </p>
            }
          </div>

          <button type="submit" class="btn-primary" [disabled]="submitting()">
            @if (submitting()) {
              <span class="btn-spinner" aria-hidden="true"></span>
            }
            Send reset link
          </button>
        </form>

        <div class="back-link-wrapper">
          <a routerLink="/login" class="back-link">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Back to sign in
          </a>
        </div>
      } @else {
        <div class="status-icon status-icon--info" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"
            />
            <polyline points="22,6 12,13 2,6" />
          </svg>
        </div>

        <h1 class="page-title">Check your email</h1>
        <p class="page-body">
          If an account exists for that email address, we've sent a password
          reset link. The link will expire in 1 hour.
        </p>
        <p class="help-note">
          Don't see it in your inbox? Check your spam or junk folder.
        </p>

        <a class="btn-primary btn-primary--link" routerLink="/login"
          >Back to sign in</a
        >

        <div class="secondary-action-wrapper">
          Didn't receive an email?
          <button type="button" class="auth-link" (click)="tryAgain()">
            Try again
          </button>
        </div>
      }
    </div>
  `,
})
export class ForgotPasswordComponent {
  /** SW60: the client's name, when one is set. */
  protected readonly clientName = brandName();
  protected readonly icon = brandIcon();
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private tenant = inject(TenantContextService);
  private toast = inject(MessageService);

  protected readonly isCentral = this.tenant.isCentral;

  // Pre-login we only know the subdomain (implementation-notes.md §1). Derive a
  // display name/initial from it; real brand/logo load post-auth via /me.
  private readonly subdomain = this.tenant.subdomain ?? '';
  protected readonly tenantName = this.subdomain
    ? this.subdomain.charAt(0).toUpperCase() + this.subdomain.slice(1)
    : 'Your workspace';
  protected readonly tenantInitial = (this.subdomain.charAt(0) || 'W').toUpperCase();

  protected readonly state = signal<'form' | 'sent'>('form');
  protected readonly submitting = signal(false);
  private readonly submitted = signal(false);
  /** Form-level error banner (rate limiting). */
  protected readonly formError = signal<string | null>(null);
  /** Server-side field error (400 VALIDATION_FAILED). */
  private readonly serverFieldError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');

  constructor() {
    afterNextRender(() => {
      if (emailFocusUsed) return;
      emailFocusUsed = true;
      const active = document.activeElement;
      if (!active || active === document.body) this.emailInput()?.nativeElement.focus();
    });

    // Clear the stale server-side field error as soon as the user edits the
    // email, so a corrected value drops the red error/aria-invalid state
    // immediately instead of lingering until the next submit.
    this.form.controls.email.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.serverFieldError.set(null));
  }

  protected showEmailError(): boolean {
    if (this.serverFieldError()) return true;
    const c = this.form.controls.email;
    return c.invalid && (c.touched || this.submitted());
  }

  protected emailErrorText(): string {
    const server = this.serverFieldError();
    if (server) return server;
    const c = this.form.controls.email;
    if (c.hasError('required')) return 'Please enter your email address.';
    return 'Please enter a valid email address.';
  }

  protected async onSubmit(): Promise<void> {
    this.submitted.set(true);
    this.formError.set(null);
    this.serverFieldError.set(null);

    if (this.form.invalid) {
      this.form.controls.email.markAsTouched();
      return;
    }

    this.submitting.set(true);
    const email = this.form.controls.email.value.trim();
    try {
      await this.auth.requestPasswordReset(email);
      this.state.set('sent');
    } catch (err) {
      const e = apiError(err);
      if (e.code === 'RATE_LIMITED' || e.statusCode === 429) {
        // The API says how long to wait (BP-1.6).
        this.formError.set(e.message || 'Too many attempts. Please try again in a few minutes.');
      } else if (e.code === 'VALIDATION_FAILED' || e.statusCode === 400) {
        this.serverFieldError.set(
          e.message || 'Please enter a valid email address.',
        );
      } else {
        this.toast.add({
          severity: 'error',
          summary: 'Something went wrong',
          detail: e.message || 'Please try again in a moment.',
          life: 3000,
        });
      }
    } finally {
      this.submitting.set(false);
    }
  }

  /** Back to the form from the success screen (keeps the entered email). */
  protected tryAgain(): void {
    this.state.set('form');
    this.submitted.set(false);
    this.formError.set(null);
    this.serverFieldError.set(null);
  }
}

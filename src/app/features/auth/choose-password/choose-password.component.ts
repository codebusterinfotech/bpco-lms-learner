// src/app/features/auth/choose-password/choose-password.component.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { continueAfterPasswordChoice } from '../../../core/auth/post-login';
import { MeService } from '../../../core/profile/me.service';
import { PasswordRequirementsComponent } from '../../../shared/password/password-requirements.component';
import { passwordValid } from '../../../shared/password/password-policy';

/**
 * Choose your own password — `/choose-password` (BP-1.3, DEC-21).
 *
 * Shown when an admin set this person's password with "must change at first
 * sign-in". The API refuses everything else (403 AUTH_PASSWORD_CHANGE_REQUIRED)
 * until they do, so this page has no app menu: just the form and "Sign out".
 * Uses the normal change-password endpoint (temporary password = current).
 * Afterwards the person continues exactly as after a normal sign-in.
 */
@Component({
  selector: 'app-choose-password',
  imports: [ReactiveFormsModule, PasswordRequirementsComponent],
  template: `
    <div class="auth-card">
      <h1 class="page-title">Choose your own password</h1>
      <p class="page-subtitle">
        Your admin set a temporary password for you. Choose your own to continue.
      </p>

      <form [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="form-group">
          <label class="form-label" for="temporary-password">Temporary password</label>
          <div class="form-input-wrapper">
            <input
              class="form-input has-icon"
              [class.is-invalid]="wrongTemporary()"
              [type]="show() ? 'text' : 'password'"
              id="temporary-password"
              formControlName="currentPassword"
              autocomplete="current-password"
            />
            <button
              type="button"
              class="password-toggle"
              [attr.aria-label]="show() ? 'Hide passwords' : 'Show passwords'"
              (click)="show.set(!show())"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>
          @if (wrongTemporary()) {
            <p class="field-error">That is not the temporary password your admin set.</p>
          }
        </div>

        <div class="form-group">
          <label class="form-label" for="new-password">New password</label>
          <input
            class="form-input"
            [type]="show() ? 'text' : 'password'"
            id="new-password"
            formControlName="newPassword"
            autocomplete="new-password"
          />
          <app-password-requirements [value]="newPassword()" />
          @if (sameAsTemporary()) {
            <p class="field-error">Choose a password different from the temporary one.</p>
          }
        </div>

        <div class="form-group">
          <label class="form-label" for="confirm-password">Confirm new password</label>
          <input
            class="form-input"
            [class.is-invalid]="mismatch()"
            [type]="show() ? 'text' : 'password'"
            id="confirm-password"
            formControlName="confirmPassword"
            autocomplete="new-password"
          />
          @if (mismatch()) {
            <p class="field-error">Passwords don't match</p>
          }
        </div>

        @if (formError(); as msg) {
          <p class="field-error" role="alert">{{ msg }}</p>
        }

        <button type="submit" class="btn-primary" [disabled]="!canSubmit() || submitting()">
          @if (submitting()) {
            <span class="btn-spinner"></span> Saving…
          } @else {
            Save and continue
          }
        </button>
      </form>

      <div class="back-link-wrapper">
        <button type="button" class="back-link link-button" (click)="signOut()">Sign out</button>
      </div>
    </div>
  `,
  styles: [
    `
      .link-button {
        background: none;
        border: 0;
        padding: 0;
        cursor: pointer;
        font: inherit;
      }
    `,
  ],
})
export class ChoosePasswordComponent implements OnInit {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private meApi = inject(MeService);
  private router = inject(Router);

  protected readonly show = signal(false);
  protected readonly submitting = signal(false);
  protected readonly wrongTemporary = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  private readonly current = toSignal(this.form.controls.currentPassword.valueChanges, { initialValue: '' });
  protected readonly newPassword = toSignal(this.form.controls.newPassword.valueChanges, { initialValue: '' });
  private readonly confirm = toSignal(this.form.controls.confirmPassword.valueChanges, { initialValue: '' });

  protected readonly sameAsTemporary = computed(
    () => this.newPassword().length > 0 && this.newPassword() === this.current(),
  );
  protected readonly mismatch = computed(
    () => this.confirm().length > 0 && this.confirm() !== this.newPassword(),
  );
  protected readonly canSubmit = computed(
    () =>
      this.current().length > 0 &&
      passwordValid(this.newPassword()) &&
      !this.sameAsTemporary() &&
      this.confirm() === this.newPassword(),
  );

  async ngOnInit(): Promise<void> {
    // Opened without needing it (bookmark, back button): carry on as normal.
    const me = this.auth.me() ? this.auth.me() : (await this.auth.refreshUser(), this.auth.me());
    if (me && !me.passwordChangeRequired) continueAfterPasswordChoice(this.auth, this.router);
  }

  async onSubmit(): Promise<void> {
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    this.wrongTemporary.set(false);
    this.formError.set(null);
    try {
      await firstValueFrom(
        this.meApi.changePassword({
          currentPassword: this.form.controls.currentPassword.value,
          newPassword: this.form.controls.newPassword.value,
        }),
      );
      await this.auth.refreshUser();
      continueAfterPasswordChoice(this.auth, this.router);
    } catch (err) {
      const e = apiError(err);
      if (e.code === 'PASSWORD_CURRENT_WRONG' || e.code === 'AUTH_INVALID_CREDENTIALS') {
        this.wrongTemporary.set(true);
      } else {
        this.formError.set(e.message || 'Something went wrong. Please try again.');
      }
      this.submitting.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.auth.logout();
    void this.router.navigate(['/login'], { replaceUrl: true });
  }
}

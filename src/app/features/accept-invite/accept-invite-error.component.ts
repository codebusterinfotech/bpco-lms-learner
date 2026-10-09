// src/app/features/accept-invite/accept-invite-error.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Icon variant + copy for each token error state (accept-invite-error mockup). */
interface ErrorConfig {
  variant: 'danger' | 'warn' | 'info';
  icon: 'x-circle' | 'clock' | 'check-circle' | 'envelope';
  heading: string;
  body: string;
  /** When present, renders a full-width primary CTA linking to /login. */
  cta?: string;
}

/**
 * Config map keyed by the backend error code. Copy is lifted verbatim from
 * accept-invite-error-desktop.html; INVITE_EMAIL_TAKEN copy comes from the
 * accept-invite POST error branch (flows.md Flow 5). Unknown codes fall back to
 * the INVITE_TOKEN_INVALID screen.
 */
const ERROR_CONFIGS: Record<string, ErrorConfig> = {
  // Too many failed invite lookups from this network (BP-1.6).
  AUTH_RATE_LIMITED: {
    variant: 'warn',
    icon: 'clock',
    heading: 'Too many attempts',
    body: 'Please wait a few minutes, then open the link from your invite email again.',
  },
  INVITE_TOKEN_INVALID: {
    variant: 'danger',
    icon: 'x-circle',
    heading: 'Invalid invite link',
    body: "This invite link doesn't look correct. Please check the URL or contact your workspace admin for a new invitation.",
  },
  INVITE_TOKEN_EXPIRED: {
    variant: 'warn',
    icon: 'clock',
    heading: 'This invite has expired',
    body: 'Invite links are valid for 7 days. Please ask your admin to send you a new invitation.',
  },
  INVITE_TOKEN_USED: {
    variant: 'info',
    icon: 'check-circle',
    heading: 'This invite has already been used',
    body: "Looks like you've already activated your account with this invitation. Sign in to access your workspace.",
    cta: 'Sign in',
  },
  INVITE_TOKEN_INVALIDATED: {
    variant: 'warn',
    icon: 'envelope',
    heading: 'This invite link is no longer valid',
    body: 'A newer invitation was sent to you. Please check your inbox for the most recent invite email and use that link instead.',
  },
  INVITE_EMAIL_TAKEN: {
    variant: 'info',
    icon: 'check-circle',
    heading: 'Email already in use',
    body: 'This email is already associated with another account. Please sign in instead.',
    cta: 'Sign in',
  },
};

/**
 * Accept-invite token error states (implementation-notes §7). Renders one of the
 * five branched screens inside the container's `.auth-card`, driven purely by
 * the `errorCode` input. The optional `tenant` input carries context for
 * potential future branding; the mockup error cards themselves are tenant-neutral.
 */
@Component({
  selector: 'app-accept-invite-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div
      class="status-icon"
      [class.status-icon--danger]="cfg().variant === 'danger'"
      [class.status-icon--warn]="cfg().variant === 'warn'"
      [class.status-icon--info]="cfg().variant === 'info'"
    >
      @switch (cfg().icon) {
        @case ('x-circle') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
        }
        @case ('clock') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        }
        @case ('check-circle') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        }
        @case ('envelope') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
        }
      }
    </div>

    <h1 class="page-title">{{ cfg().heading }}</h1>
    <p class="page-body">{{ cfg().body }}</p>

    @if (cfg().cta; as cta) {
      <a class="btn-primary btn-primary--link" routerLink="/login">{{ cta }}</a>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        text-align: center;
      }

      /* Center the 56px status circle within the (left-aligned) auth-card. */
      .status-icon {
        margin-left: auto;
        margin-right: auto;
      }

      /* Icon variants mapped onto the semantic status tokens (mockup tints). */
      .status-icon--danger {
        background: var(--color-danger-border);
        color: var(--color-danger);
      }
      .status-icon--warn {
        background: var(--color-warning-soft);
        color: var(--color-warning);
      }
      .status-icon--info {
        background: var(--color-info-soft);
        color: var(--color-info);
      }
    `,
  ],
})
export class AcceptInviteErrorComponent {
  /** Backend token error code (invites.models InviteErrorCode). */
  readonly errorCode = input.required<string>();
  /** Tenant context (unused by the mockup copy; accepted for API compliance). */
  readonly tenant = input<{ name: string } | null>(null);

  protected readonly cfg = computed(
    () => ERROR_CONFIGS[this.errorCode()] ?? ERROR_CONFIGS['INVITE_TOKEN_INVALID'],
  );
}

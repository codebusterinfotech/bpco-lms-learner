// src/app/shared/password/password-requirements.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { passwordRules } from './password-policy';

/**
 * The live "PASSWORD MUST HAVE" checklist panel (Module 2 mockups; system rule
 * #13). Reused by Change Password + Accept Invite. Pass the current password
 * value; the panel reflects the 3 rules, ticking each green as it's met. Rule
 * gating (canSubmit) is done by the host via {@link passwordValid}.
 */
@Component({
  selector: 'app-password-requirements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pw-reqs" role="status" aria-live="polite">
      <div class="pw-reqs-title">Password must have</div>
      <ul class="pw-reqs-list">
        <li class="pw-req" [class.met]="rules().length">
          <span class="pw-req-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          At least 8 characters
        </li>
        <li class="pw-req" [class.met]="rules().letter">
          <span class="pw-req-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          At least one letter
        </li>
        <li class="pw-req" [class.met]="rules().number">
          <span class="pw-req-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          At least one number
        </li>
      </ul>
    </div>
  `,
  styles: [
    `
      .pw-reqs {
        background: var(--color-bg);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        padding: var(--space-3) var(--space-4);
      }
      .pw-reqs-title {
        font-size: var(--text-xs);
        font-weight: var(--weight-semibold);
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--color-text-light);
        margin-bottom: var(--space-2);
      }
      .pw-reqs-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .pw-req {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        font-size: var(--text-base);
        color: var(--color-text-muted);
        transition: color var(--transition-base);
      }
      .pw-req-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        border: 2px solid var(--color-border-strong);
        border-radius: var(--radius-full);
        color: transparent;
        transition:
          background var(--transition-base),
          border-color var(--transition-base),
          color var(--transition-base);
      }
      .pw-req-icon svg {
        width: 11px;
        height: 11px;
      }
      .pw-req.met {
        color: var(--color-text);
      }
      .pw-req.met .pw-req-icon {
        background: var(--color-success-soft);
        border-color: var(--color-success-soft);
        color: var(--color-success);
      }
    `,
  ],
})
export class PasswordRequirementsComponent {
  /** Current password value to evaluate the 3 rules against. */
  readonly value = input<string>('');
  protected readonly rules = computed(() => passwordRules(this.value()));
}

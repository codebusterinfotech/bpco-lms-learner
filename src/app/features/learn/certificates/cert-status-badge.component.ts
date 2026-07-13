// src/app/features/learn/certificates/cert-status-badge.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { CertStatus } from '../models/learner.models';

/**
 * Certificate status pill (mockups 01/04). One pill per CertStatus with the
 * literal status palette (emerald / amber / slate / red — NOT the tenant brand),
 * the matching line-icon, and status copy. Expiring copy derives from
 * days_until_expiry ("Expires today" / "Expires tomorrow" / "Expiring in N days").
 */
@Component({
  selector: 'app-cert-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="pill" [attr.data-status]="status()">
      @switch (status()) {
        @case ('expiring_soon') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></svg>
        }
        @case ('expired') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="15" x2="16" y2="15" /></svg>
        }
        @case ('revoked') {
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg>
        }
      }
      {{ label() }}
    </span>
  `,
  styles: [
    `
      :host { display: inline-flex; }
      .pill { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; line-height: 1.4; border: 1px solid transparent; white-space: nowrap; }
      .pill svg { width: 13px; height: 13px; flex: 0 0 auto; }
      .pill[data-status='active'] { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
      .pill[data-status='expiring_soon'] { background: #fffbeb; color: #b45309; border-color: #fde68a; }
      .pill[data-status='expired'] { background: #f5f5f4; color: #57534e; border-color: #d6d3d1; }
      .pill[data-status='revoked'] { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
    `,
  ],
})
export class CertStatusBadgeComponent {
  readonly status = input.required<CertStatus>();
  readonly daysUntilExpiry = input<number | null>(null);

  protected readonly label = computed<string>(() => {
    switch (this.status()) {
      case 'active':
        return 'Active';
      case 'expired':
        return 'Expired';
      case 'revoked':
        return 'Revoked';
      case 'expiring_soon': {
        const d = this.daysUntilExpiry();
        if (d == null) return 'Expiring soon';
        if (d <= 0) return 'Expires today';
        if (d === 1) return 'Expires tomorrow';
        return `Expiring in ${d} days`;
      }
    }
  });
}

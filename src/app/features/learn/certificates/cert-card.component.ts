// src/app/features/learn/certificates/cert-card.component.ts
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { differenceInMonths, format, formatDistanceToNowStrict } from 'date-fns';
import type { CertificateListItem } from '../models/learner.models';
import { CertStatusBadgeComponent } from './cert-status-badge.component';

/**
 * Reusable certificate card (icon chip + course title + issued line + status
 * badge + chevron), linking to the certificate detail page. Extracted from the
 * certificate library so the course-detail page can surface the same card above
 * "Continue where you left off" once a course's certificate is issued.
 */
@Component({
  selector: 'app-cert-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CertStatusBadgeComponent],
  template: `
    <a class="cert-card" [routerLink]="['/profile/certificates', cert().cert_id_text]">
      <span class="cert-icon-chip" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15l-2 5 3-2 3 2-2-5" /><circle cx="12" cy="10" r="5" /></svg>
      </span>

      <div class="cert-body">
        <div class="cert-head-row">
          <span class="cert-title">Certificate - {{ cert().course_title }}</span>
          <svg class="chevron chevron--m" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </div>
        <div class="cert-date">{{ dateLine() }}<span class="abs">{{ absDate() }}</span></div>
        @if (cert().signatory_name) {
          <div class="cert-signatory">Signed by {{ cert().signatory_name }}</div>
        }
        <div class="cert-badge-row">
          <app-cert-status-badge [status]="cert().status" [daysUntilExpiry]="cert().days_until_expiry" />
        </div>
      </div>

      <div class="cert-right">
        <app-cert-status-badge [status]="cert().status" [daysUntilExpiry]="cert().days_until_expiry" />
        <svg class="chevron chevron--d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </div>
    </a>
  `,
  styles: [
    `
      :host { display: block; }
      .cert-card { display: flex; align-items: center; gap: 16px; padding: 16px 20px; background: var(--card-bg, #fff); border: 1px solid var(--border, #e7e5e4); border-radius: 12px; text-decoration: none; color: inherit; transition: border-color 120ms, box-shadow 120ms; }
      .cert-card:hover { border-color: #d6d3d1; box-shadow: 0 2px 8px rgba(28, 25, 23, 0.06); }
      .cert-icon-chip { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--brand, #1d4ed8) 10%, transparent); color: var(--brand, #1d4ed8); svg { width: 20px; height: 20px; } }
      .cert-body { flex: 1; min-width: 0; }
      .cert-head-row { display: flex; align-items: flex-start; gap: 8px; }
      .cert-title { flex: 1; min-width: 0; font-size: 0.94rem; font-weight: 600; color: var(--text, #1c1917); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cert-date { font-size: 0.82rem; color: var(--text-muted, #78716c); line-height: 1.3; margin-top: 3px; }
      .cert-date .abs { color: #a8a29e; font-size: 0.76rem; margin-left: 4px; }
      .cert-signatory { font-size: 0.76rem; color: #a8a29e; margin-top: 2px; }
      .cert-badge-row { display: none; margin-top: 8px; }
      .cert-right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: 0 0 auto; min-width: 130px; }
      .chevron { color: #a8a29e; flex: 0 0 auto; width: 18px; height: 18px; }
      .chevron--m { display: none; margin-top: 2px; }
      .chevron--d { margin-top: 4px; }
      .cert-card:hover .chevron { color: var(--brand, #ea580c); }

      @media (max-width: 640px) {
        .cert-card { align-items: flex-start; gap: 12px; padding: 14px; }
        .cert-icon-chip { width: 36px; height: 36px; border-radius: 9px; svg { width: 18px; height: 18px; } }
        .cert-title { white-space: normal; overflow: visible; }
        .cert-date .abs { display: none; }
        .cert-badge-row { display: flex; }
        .chevron--m { display: block; }
        .cert-right { display: none; }
      }
    `,
  ],
})
export class CertCardComponent {
  readonly cert = input.required<CertificateListItem>();

  /** "Issued 3 days ago" (month granularity past a year). */
  protected dateLine(): string {
    const d = new Date(this.cert().issued_at);
    if (Number.isNaN(d.getTime())) return '';
    const opts = Math.abs(differenceInMonths(new Date(), d)) >= 12 ? ({ unit: 'month' } as const) : {};
    return `Issued ${formatDistanceToNowStrict(d, { addSuffix: true, ...opts })}`;
  }

  /** Absolute "3 Jul 2026" companion. */
  protected absDate(): string {
    const d = new Date(this.cert().issued_at);
    return Number.isNaN(d.getTime()) ? '' : format(d, 'd MMM yyyy');
  }
}

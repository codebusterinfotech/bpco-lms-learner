// src/app/features/learn/certificates/cert-library.component.ts
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { differenceInMonths, format, formatDistanceToNowStrict } from 'date-fns';
import { LearnerApiClient } from '../data/learner-api.client';
import type {
  CertCountsByStatus,
  CertificateListItem,
  CertStatus,
} from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { CertStatusBadgeComponent } from './cert-status-badge.component';

interface PillDef {
  status: CertStatus;
  label: string;
  tone: 'active' | 'expiring' | 'expired' | 'revoked';
  clock?: boolean;
}

/**
 * Certificate library (mockups 01 / 02b / 03 / 06). A top-level nav route
 * (/certificates) — NOT the packet's profile sub-tab, so there is no tab bar.
 * Fetches the whole library once, keeps `counts_by_status` for the pill row, and
 * client-filters the card list by the selected status (so the pills always show
 * the full counts, per mockup 06). First-time-empty and filtered-empty states
 * diverge on copy + CTA. Skeletons only appear after 300ms to avoid a flash.
 */
@Component({
  selector: 'app-cert-library',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkeletonComponent, CertStatusBadgeComponent],
  templateUrl: './cert-library.component.html',
  styleUrl: './cert-library.component.scss',
})
export class CertLibraryComponent {
  private readonly api = inject(LearnerApiClient);

  protected readonly items = signal<CertificateListItem[]>([]);
  protected readonly counts = signal<CertCountsByStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly showSkeleton = signal(false);
  protected readonly error = signal(false);
  protected readonly selectedStatus = signal<CertStatus | null>(null);

  /** Client-side status filter over the once-fetched library. */
  protected readonly visibleItems = computed<CertificateListItem[]>(() => {
    const s = this.selectedStatus();
    const all = this.items();
    return s ? all.filter((c) => c.status === s) : all;
  });

  protected readonly pillDefs: PillDef[] = [
    { status: 'active', label: 'Active', tone: 'active' },
    { status: 'expiring_soon', label: 'Expiring soon', tone: 'expiring', clock: true },
    { status: 'expired', label: 'Expired', tone: 'expired' },
    { status: 'revoked', label: 'Revoked', tone: 'revoked' },
  ];

  private skeletonTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.showSkeleton.set(false);
    if (this.skeletonTimer) clearTimeout(this.skeletonTimer);
    // Hold the skeletons back 300ms so a fast response never flashes them.
    this.skeletonTimer = setTimeout(() => {
      if (this.loading()) this.showSkeleton.set(true);
    }, 300);
    try {
      const res = await this.api.getCertificates();
      this.items.set(res.data);
      this.counts.set(res.counts_by_status);
    } catch {
      this.error.set(true);
    } finally {
      if (this.skeletonTimer) clearTimeout(this.skeletonTimer);
      this.skeletonTimer = null;
      this.showSkeleton.set(false);
      this.loading.set(false);
    }
  }

  // ---- pills / filter -------------------------------------------------------
  protected count(s: CertStatus): number {
    const c = this.counts();
    return c ? c[s] : 0;
  }

  /** Active is always offered; the rest only when they have members. */
  protected pillVisible(s: CertStatus): boolean {
    return s === 'active' ? true : this.count(s) > 0;
  }

  protected togglePill(s: CertStatus): void {
    this.selectedStatus.update((cur) => (cur === s ? null : s));
  }

  protected clearFilter(): void {
    this.selectedStatus.set(null);
  }

  /** Lowercase word for the filter-status line ("Showing 3 expired certificates"). */
  protected filterWord(): string {
    switch (this.selectedStatus()) {
      case 'expiring_soon':
        return 'expiring';
      case 'expired':
        return 'expired';
      case 'revoked':
        return 'revoked';
      case 'active':
        return 'active';
      default:
        return '';
    }
  }

  // ---- card copy ------------------------------------------------------------
  /** "Issued 3 days ago" / "Issued 13 months ago" — the list keeps the *issued*
   *  line on every card (incl. expired/revoked), matching mockup 01; the status
   *  is carried by the badge, and the expiry date lives on the detail screen. */
  protected dateLine(c: CertificateListItem): string {
    const d = new Date(c.issued_at);
    if (Number.isNaN(d.getTime())) return '';
    // Force month granularity past a year so old certs read "13 months ago".
    const opts =
      Math.abs(differenceInMonths(new Date(), d)) >= 12 ? ({ unit: 'month' } as const) : {};
    return `Issued ${formatDistanceToNowStrict(d, { addSuffix: true, ...opts })}`;
  }

  /** Absolute "3 Jul 2026" companion to the relative line (issue date). */
  protected absDate(c: CertificateListItem): string {
    const d = new Date(c.issued_at);
    return Number.isNaN(d.getTime()) ? '' : format(d, 'd MMM yyyy');
  }
}

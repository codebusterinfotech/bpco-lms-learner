// src/app/features/learn/certificates/cert-detail.component.ts
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { format } from 'date-fns';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/auth/auth.service';
import { LearnerApiClient } from '../data/learner-api.client';
import type { CertificateDetail } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { openCertificate } from './cert-certificate';
import { CertRenderComponent } from './cert-render.component';
import { CertStatusBadgeComponent } from './cert-status-badge.component';

/**
 * Certificate detail page (mockups 04 desktop / 05 mobile), route
 * /certificates/:certId. There is no dedicated detail GET — the list row already
 * carries everything (§7), so we fetch GET /learner/certificates and resolve the
 * matching cert_id_text, then enrich it with the learner + tenant (auth context)
 * into a CertificateDetail for the inline render + metadata block.
 *
 * Two-column on desktop (sticky preview left, metadata + actions right); the same
 * DOM stacks to a single column below 720px (mockup 05) via CSS only.
 */
@Component({
  selector: 'app-cert-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkeletonComponent, CertRenderComponent, CertStatusBadgeComponent],
  templateUrl: './cert-detail.component.html',
  styleUrl: './cert-detail.component.scss',
})
export class CertDetailComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly certId = computed(() => this.params().get('certId') ?? '');

  protected readonly cert = signal<CertificateDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);

  // Copy-to-clipboard transient feedback: which target ('caption' | 'id') last copied.
  protected readonly copied = signal<'caption' | 'id' | null>(null);

  // Download state. `downloading` gates the spinner/label; `downloadBlocked` latches
  // a 410 (revoked) so the button stays disabled; `downloadError` is a friendly note.
  protected readonly downloading = signal(false);
  protected readonly downloadBlocked = signal(false);
  protected readonly downloadError = signal<string | null>(null);

  /** Revoked certs can't be downloaded — proactively (status) or after a 410. */
  protected readonly isRevoked = computed(
    () => this.cert()?.status === 'revoked' || this.downloadBlocked(),
  );

  protected readonly issuedAbs = computed(() => this.fmtDate(this.cert()?.issued_at ?? null));
  protected readonly expiresAbs = computed(() => this.fmtDate(this.cert()?.expires_at ?? null));

  constructor() {
    effect(() => {
      const id = this.certId();
      if (id) void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.cert.set(null);
    this.downloadBlocked.set(false);
    this.downloadError.set(null);
    try {
      const res = await this.api.getCertificates();
      const item = res.data.find((c) => c.cert_id_text === id) ?? null;
      if (!item) {
        this.notFound.set(true);
        return;
      }
      this.cert.set({
        ...item,
        awarded_to_name: this.auth.currentUser()?.name ?? '',
        tenant_name: this.auth.me()?.tenant?.name ?? this.auth.currentUser()?.subdomain ?? '',
      });
    } catch {
      // Any failure to resolve the cert → the friendly "isn't available" state.
      this.notFound.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** "3 Jul 2026" — empty string when the ISO date is missing/invalid. */
  private fmtDate(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : format(d, 'd MMM yyyy');
  }

  /** Tap-to-copy the cert id; shows a transient "Copied" on the tapped target. */
  protected async copy(target: 'caption' | 'id', text: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(target);
      setTimeout(() => {
        if (this.copied() === target) this.copied.set(null);
      }, 2000);
    } catch {
      // Clipboard blocked (insecure context / permission) — silently ignore.
    }
  }

  /**
   * Mock "Download PDF": confirm readiness with the backend, then open the
   * printable A4-landscape tab. 410 → latch revoked (button disables); 404 → note.
   * Expired certs still download (PRD Decision 12).
   */
  protected async download(): Promise<void> {
    const cert = this.cert();
    if (!cert || this.downloading() || this.isRevoked()) return;
    this.downloading.set(true);
    this.downloadError.set(null);
    try {
      if (this.api.certificateDownloadReturnsPdf) {
        // Live: the backend renders the branded A4 PDF — open it directly.
        if (typeof window !== 'undefined') {
          window.open(
            this.api.certificateDownloadUrl(cert.cert_id_text),
            '_blank',
            'noopener,noreferrer',
          );
        }
        return;
      }
      // Mock: no server PDF — confirm readiness, then open the printable client render.
      await this.api.downloadCertificate(cert.cert_id_text);
      openCertificate({
        courseTitle: cert.course_title,
        learnerName: cert.awarded_to_name,
        issuedAt: cert.issued_at,
        certIdText: cert.cert_id_text,
        signatoryName: cert.signatory_name,
        signatoryTitle: cert.signatory_title,
        tenantName: cert.tenant_name,
        brandColor: '',
      });
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 410) {
        this.downloadBlocked.set(true);
        this.toast.add({
          severity: 'error',
          summary: 'This certificate has been revoked and can no longer be downloaded.',
          life: 5000,
        });
        // Re-fetch so the status badge refreshes to Revoked.
        void this.load(cert.cert_id_text);
      } else if (e instanceof HttpErrorResponse && e.status === 404) {
        this.downloadError.set("We couldn't find this certificate to download. It may have been removed.");
      } else {
        this.downloadError.set('Something went wrong preparing your PDF. Please try again.');
      }
    } finally {
      this.downloading.set(false);
    }
  }

  /**
   * Open the public verification page. Use the current origin so it always lands
   * on a working page in whatever environment the learner is browsing — the verify
   * route is cross-tenant and served on every host, so demo/dev/prod each resolve
   * their own certs. (The old hard-coded elevityhub.com sent dev/demo learners to
   * production, which doesn't hold their cert.) The backend's canonical
   * verification_url — env-configured, identical to the PDF — is the fallback for
   * any context without a browser origin.
   */
  protected openVerify(c: CertificateDetail): void {
    if (typeof window === 'undefined') return;
    const origin = window.location.origin;
    const url = origin
      ? `${origin}/verify/${encodeURIComponent(c.cert_id_text)}`
      : c.verification_url ?? '';
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }
}

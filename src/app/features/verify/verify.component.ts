// src/app/features/verify/verify.component.ts
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { format } from 'date-fns';
import { environment } from '../../../environments/environment';
import { brandIcon, brandName } from '../../core/brand/brand';

type Kind = 'valid' | 'expiring' | 'expired' | 'revoked' | 'missing' | 'bad';

interface VerifyDetails {
  learner: string;
  course: string;
  tenant: string | null;
  signatory: string | null;
  signatory_title: string | null;
  issued_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
}
interface VerifyData {
  kind: Kind;
  cert_id: string;
  preview_url: string | null;
  details: VerifyDetails | null;
}

interface StateMeta {
  cls: string; // state modifier class → drives emblem/badge colours in SCSS
  icon: 'check' | 'clock' | 'x' | 'alert';
  badge: string;
  title: string;
  sub: string;
}

/**
 * Public certificate verification page (learner SPA route /verify/:certId).
 * Unauthenticated and cross-tenant — a third party pastes a cert ID and sees a
 * trust-signalling confirmation. Mirrors the handover mockup
 * (module-6/public/01-verify-page.html): warm stone palette, Elevity-orange top
 * bar (never the tenant's brand colour), status emblem, 2-column detail grid,
 * and the certificate image. Data comes from the public GET /verify/:id/data.
 */
@Component({
  selector: 'app-verify',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  templateUrl: './verify.component.html',
  styleUrl: './verify.component.scss',
})
export class VerifyComponent {
  private readonly http = inject(HttpClient);
  /** SW4: the client's name, when one is set; else the ElevityHub wordmark shows. */
  protected readonly clientName = brandName();
  protected readonly icon = brandIcon();
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(true);
  protected readonly data = signal<VerifyData | null>(null);
  protected readonly certId = signal(this.route.snapshot.paramMap.get('certId') ?? '');
  protected readonly imgFailed = signal(false);

  private static readonly META: Record<Kind, StateMeta> = {
    valid:    { cls: 'v--valid',   icon: 'check', badge: 'Active',        title: 'Certificate verified',               sub: 'This certificate has been confirmed as authentic.' },
    expiring: { cls: 'v--expiring',icon: 'clock', badge: 'Expiring soon', title: 'Certificate verified',               sub: 'This certificate is authentic and currently valid.' },
    expired:  { cls: 'v--expired', icon: 'clock', badge: 'Expired',       title: 'Certificate expired',                sub: 'This certificate is genuine, but its validity period has ended.' },
    revoked:  { cls: 'v--revoked', icon: 'x',     badge: 'Revoked',       title: 'Certificate revoked',                sub: 'This certificate has been revoked by the issuer and is no longer valid.' },
    missing:  { cls: 'v--invalid', icon: 'alert', badge: 'Invalid',       title: 'This certificate cannot be verified', sub: '' },
    bad:      { cls: 'v--invalid', icon: 'alert', badge: 'Invalid',       title: 'This certificate cannot be verified', sub: 'The certificate ID format is not recognised. Please check it and try again.' },
  };

  protected readonly meta = computed<StateMeta | null>(() => {
    const d = this.data();
    if (!d) return null;
    const m = { ...VerifyComponent.META[d.kind] };
    // The not-found subline names the ID the visitor typed.
    if (d.kind === 'missing') {
      m.sub = `The certificate ID ${d.cert_id} is not recognised. It may be mistyped or the certificate may have been withdrawn.`;
    }
    return m;
  });

  /** Amber/slate/red line under the header for non-active certs. */
  protected readonly stateNote = computed(() => {
    const d = this.data();
    if (!d?.details) return '';
    if (d.kind === 'expiring') return `Expires on ${this.fmt(d.details.expires_at)}`;
    if (d.kind === 'expired') return `Expired on ${this.fmt(d.details.expires_at)}`;
    if (d.kind === 'revoked') return `Revoked on ${this.fmt(d.details.revoked_at)}`;
    return '';
  });

  protected readonly signedBy = computed(() => {
    const dt = this.data()?.details;
    if (!dt) return '';
    return [dt.signatory, dt.signatory_title].filter(Boolean).join(', ');
  });

  /** Show the certificate image for valid/expiring/expired (never revoked/invalid). */
  protected readonly showImage = computed(() => {
    const d = this.data();
    return !!d?.preview_url && !this.imgFailed() && (d.kind === 'valid' || d.kind === 'expiring' || d.kind === 'expired');
  });
  protected readonly imgSrc = computed(() => {
    const url = this.data()?.preview_url;
    return url ? `${environment.apiBaseUrl}/verify/${this.certId()}/preview.png` : '';
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    const id = this.certId();
    try {
      const res = await firstValueFrom(
        this.http.get<VerifyData>(`${environment.apiBaseUrl}/verify/${encodeURIComponent(id)}/data`),
      );
      this.data.set(res);
    } catch (e) {
      // 400 (bad) / 404 (missing) carry the same JSON body with `kind`.
      const body = (e as HttpErrorResponse)?.error as VerifyData | undefined;
      this.data.set(
        body && body.kind
          ? body
          : { kind: 'missing', cert_id: id, preview_url: null, details: null },
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected fmt(iso: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : format(d, 'd MMMM yyyy');
  }

  protected expiresLabel(): string {
    return this.data()?.kind === 'expired' ? 'Expired on' : 'Expires on';
  }
  protected expiresValue(): string {
    const exp = this.data()?.details?.expires_at ?? null;
    return exp ? this.fmt(exp) : 'No expiry';
  }

  protected onImgError(): void {
    this.imgFailed.set(true);
  }
}

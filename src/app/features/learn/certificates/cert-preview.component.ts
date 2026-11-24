// src/app/features/learn/certificates/cert-preview.component.ts
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { LearnerApiClient } from '../data/learner-api.client';

/** Mock mode only (no server renderer): an image drawn by the API's own certificate layout. */
export const MOCK_CERTIFICATE_PREVIEW = 'mock/certificate-preview.png';
/** How long we keep asking while the API is still drawing a new certificate (12 x ~5 s = 1 min). */
export const PREVIEW_MAX_TRIES = 12;

type PreviewState = 'loading' | 'ready' | 'generating' | 'error' | 'revoked';

/**
 * OP112 / OP113 / OP114 (user 2026-11-25): the certificate preview is the image the
 * API draws from its one certificate layout, the same drawing as the PDF and the
 * public verify page (with the real QR code). The browser no longer draws its own
 * certificate, so the three can never look different again.
 *
 * States: loading (A4 skeleton), ready (the image), generating (API answered 202
 * while a fresh certificate is drawn; retried), revoked (no image, plain note),
 * error (could not load; Try again).
 */
@Component({
  selector: 'app-cert-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cp" [attr.data-state]="state()" data-testid="cert-preview">
      @switch (state()) {
        @case ('ready') {
          <img class="cp-img" [src]="src()" [alt]="'Certificate for ' + learnerName()" (error)="onImgError()" />
        }
        @case ('revoked') {
          <div class="cp-msg">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M4.9 4.9l14.2 14.2" /></svg>
            <b>This certificate has been revoked</b>
            <span>It can no longer be downloaded or shared.</span>
          </div>
        }
        @case ('generating') {
          <div class="cp-msg" role="status">
            <span class="cp-spin" aria-hidden="true"></span>
            <b>Preparing your certificate…</b>
            <span>This usually takes a few seconds.</span>
          </div>
        }
        @case ('error') {
          <div class="cp-msg" role="alert">
            <b>We could not load the certificate image</b>
            <span>Your certificate is safe. Please try again.</span>
            <button type="button" class="cp-retry" (click)="load()">Try again</button>
          </div>
        }
        @default {
          <div class="cp-skel" aria-label="Loading certificate"></div>
        }
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .cp {
        position: relative; max-width: 640px; margin: 0 auto; aspect-ratio: 841.89 / 595.28;
        border-radius: 10px; overflow: hidden; background: #fff;
        border: 1px solid var(--border, #e7e5e4); box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
      }
      .cp-img { display: block; width: 100%; height: 100%; object-fit: contain; }
      .cp-msg {
        position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 6px; padding: 16px; text-align: center; color: var(--text-muted, #57534e); font-size: 0.875rem;
        b { color: var(--text, #1c1917); font-size: 0.95rem; }
        svg { width: 34px; height: 34px; color: #b91c1c; margin-bottom: 4px; }
      }
      .cp-retry {
        margin-top: 8px; padding: 8px 16px; border-radius: 9px; border: 1px solid var(--border, #e7e5e4);
        background: #fff; font-weight: 600; cursor: pointer; color: var(--text, #1c1917);
      }
      .cp-spin {
        width: 26px; height: 26px; border-radius: 50%; margin-bottom: 4px;
        border: 3px solid var(--border, #e7e5e4); border-top-color: var(--brand, #ea580c); animation: cp-rot 0.8s linear infinite;
      }
      @keyframes cp-rot { to { transform: rotate(360deg); } }
      .cp-skel { position: absolute; inset: 0; background: linear-gradient(90deg, #f5f5f4 25%, #ececeb 50%, #f5f5f4 75%); background-size: 200% 100%; animation: cp-sh 1.2s infinite; }
      @keyframes cp-sh { to { background-position: -200% 0; } }
    `,
  ],
})
export class CertPreviewComponent {
  readonly certId = input.required<string>();
  readonly version = input<number>(0);
  readonly revoked = input<boolean>(false);
  readonly learnerName = input<string>('');

  private readonly api = inject(LearnerApiClient);
  protected readonly state = signal<PreviewState>('loading');
  protected readonly src = signal<string>('');
  private objectUrl: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private run = 0;

  constructor() {
    effect(() => {
      this.certId();
      this.version();
      this.revoked();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => { this.run++; this.reset(); });
  }

  /** Load (or reload) the image for the current inputs. Older runs are ignored. */
  async load(): Promise<void> {
    this.reset();
    const run = ++this.run;
    if (this.revoked()) { this.state.set('revoked'); return; }
    if (!this.api.certificateDownloadReturnsPdf) {
      // Mock mode: a fixed image drawn by the API's certificate layout.
      this.src.set(MOCK_CERTIFICATE_PREVIEW);
      this.state.set('ready');
      return;
    }
    this.state.set('loading');
    for (let tries = 0; tries < PREVIEW_MAX_TRIES; tries++) {
      try {
        const res = await this.api.getCertificatePreview(this.certId(), this.version());
        if (run !== this.run) return;
        if (res.kind === 'ready') {
          this.objectUrl = URL.createObjectURL(res.blob);
          this.src.set(this.objectUrl);
          this.state.set('ready');
          return;
        }
        this.state.set('generating');
        await new Promise<void>((resolve) => { this.timer = setTimeout(resolve, res.retryMs); });
        if (run !== this.run) return;
      } catch (e) {
        if (run !== this.run) return;
        this.state.set(e instanceof HttpErrorResponse && e.status === 410 ? 'revoked' : 'error');
        return;
      }
    }
    this.state.set('error');
  }

  protected onImgError(): void {
    this.state.set('error');
  }

  private reset(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = null; }
  }
}

// src/app/features/learn/certificates/cert-render.component.ts
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { certificateInnerHtml, type CertData } from './cert-certificate';

/**
 * Inline certificate preview (mockup 04): the slate-800 backdrop framing the
 * white certificate at A4-landscape aspect. The artwork comes from
 * certificateInnerHtml() — the SAME markup the printable tab uses — so the
 * on-screen preview and the "downloaded" PDF can never drift.
 *
 * brandColor: pass the resolved tenant colour, or leave empty to inherit --brand
 * off the host (the util then falls back to the Elevity default if neither yields).
 */
@Component({
  selector: 'app-cert-render',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="preview-backdrop" [innerHTML]="safeCertificate()"></div>`,
  styles: [
    `
      :host { display: block; }
      .preview-backdrop { box-sizing: border-box; max-width: 560px; margin: 0 auto; background: #1e293b; border-radius: 10px; padding: 24px; aspect-ratio: 297 / 210; }
    `,
  ],
})
export class CertRenderComponent {
  readonly courseTitle = input.required<string>();
  readonly learnerName = input.required<string>();
  readonly issuedAt = input.required<string>();
  readonly certIdText = input.required<string>();
  readonly signatoryName = input.required<string | null>();
  readonly signatoryTitle = input.required<string | null>();
  readonly tenantName = input.required<string>();
  readonly brandColor = input<string>('');

  private readonly sanitizer = inject(DomSanitizer);
  private readonly host = inject(ElementRef) as ElementRef<HTMLElement>;

  /** Explicit brandColor wins; otherwise read the inherited --brand off the host
   *  so the certificate adopts the active tenant colour. Empty ⇒ the util applies
   *  its Elevity-orange default. */
  private readonly resolvedBrand = computed<string>(() => {
    const explicit = this.brandColor().trim();
    if (explicit) return explicit;
    if (typeof window === 'undefined' || typeof getComputedStyle === 'undefined') return '';
    return getComputedStyle(this.host.nativeElement).getPropertyValue('--brand').trim();
  });

  protected readonly safeCertificate = computed<SafeHtml>(() => {
    const data: CertData = {
      courseTitle: this.courseTitle(),
      learnerName: this.learnerName(),
      issuedAt: this.issuedAt(),
      certIdText: this.certIdText(),
      signatoryName: this.signatoryName(),
      signatoryTitle: this.signatoryTitle(),
      tenantName: this.tenantName(),
      brandColor: this.resolvedBrand(),
    };
    return this.sanitizer.bypassSecurityTrustHtml(certificateInnerHtml(data));
  });
}

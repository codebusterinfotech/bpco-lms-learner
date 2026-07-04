// src/app/features/learn/certificates/cert-render.component.ts
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { certificateInnerHtml, type CertData } from './cert-certificate';

// The artwork (certificateInnerHtml) is styled in fixed px tuned for this design
// size — the width the desktop frame gives it. We render it at exactly this size
// and CSS-scale the whole block to fit the frame, so every px (fonts, QR, padding)
// scales proportionally and the card can never overflow on a narrow screen.
const CERT_W = 512; // intrinsic design width (px)
const CERT_H = 362; // CERT_W * 210 / 297 (A4 landscape)
const PAD = 24; // slate backdrop padding around the card (px)

/**
 * Inline certificate preview (mockup 04): the slate-800 backdrop framing the
 * white certificate at A4-landscape aspect. The artwork comes from
 * certificateInnerHtml() — the SAME markup the printable tab uses — so the
 * on-screen preview and the "downloaded" PDF can never drift.
 *
 * The card is drawn at its intrinsic CERT_W×CERT_H and `transform: scale()`d to
 * the measured frame width (ResizeObserver), so the fixed-px typography fits any
 * viewport — on mobile it shrinks instead of bursting out of the frame.
 *
 * brandColor: pass the resolved tenant colour, or leave empty to inherit --brand
 * off the host (the util then falls back to the Elevity default if neither yields).
 */
@Component({
  selector: 'app-cert-render',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cr-frame" #frame [style.height.px]="frameHeight()">
      <div class="cr-scaler" [style.transform]="'scale(' + scale() + ')'">
        <div class="cr-cert" [innerHTML]="safeCertificate()"></div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .cr-frame {
        box-sizing: border-box;
        position: relative;
        max-width: ${CERT_W + PAD * 2}px;
        margin: 0 auto;
        background: #1e293b;
        border-radius: 10px;
        overflow: hidden;
      }
      .cr-scaler {
        position: absolute;
        top: ${PAD}px;
        left: ${PAD}px;
        width: ${CERT_W}px;
        height: ${CERT_H}px;
        transform-origin: top left;
      }
      .cr-cert {
        width: 100%;
        height: 100%;
      }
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
  private readonly frame = viewChild<ElementRef<HTMLElement>>('frame');

  /** Scale factor + resulting backdrop height, driven by the frame's live width. */
  protected readonly scale = signal(1);
  protected readonly frameHeight = signal(CERT_H + PAD * 2);

  constructor() {
    // Fit the fixed-size card to the frame width; the backdrop height follows the
    // scaled card so the padding stays even and nothing overflows.
    effect((onCleanup) => {
      const el = this.frame()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const measure = () => {
        const innerW = el.clientWidth - PAD * 2;
        if (innerW <= 0) return;
        const f = innerW / CERT_W;
        if (Math.abs(f - this.scale()) > 0.001) {
          this.scale.set(f);
          this.frameHeight.set(Math.round(CERT_H * f + PAD * 2));
        }
      };
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      measure();
      onCleanup(() => ro.disconnect());
    });
  }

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

// src/app/features/learn/lesson/viewers/gallery-viewer.component.ts
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import type { GalleryImage, PositionSaveBody, ProgressPayload } from '../../models/learner.models';
import { LinkRenewal, type RenewContent } from './link-renewal';
import { KeyActivateDirective } from '../../../../shared/a11y/key-activate.directive';

interface GalleryContent { images: GalleryImage[] }

function byPosition(images: GalleryImage[]): GalleryImage[] {
  return [...images].sort((a, b) => a.position - b.position);
}

/**
 * Image gallery viewer (L07). A carousel with prev/next + a thumbnail strip;
 * engagement = images viewed / total and must reach 100% (view every image).
 * Images come from signed CDN links (SEC61); a link that runs out is renewed quietly
 * on the same image (DEC-76). No right-click menu on the images (LF31).
 */
@Component({
  selector: 'app-gallery-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyActivateDirective],
  template: `
    <div class="gal" [class.gal--immersive]="immersive()" (contextmenu)="$event.preventDefault()">
      <div class="gal-main">
      <figure class="gal-figure" (touchstart)="onTouchStart($event)" (touchend)="onTouchEnd($event)">
        @if (current(); as img) {
          <img [src]="img.thumbnail_large_url || img.storage_url" [alt]="img.caption || 'Gallery image ' + (index() + 1)" role="button" tabindex="0" appKeyActivate (click)="openZoom()" (error)="onImageError(img)" />
          @if (img.caption) { <figcaption class="gal-cap"><span class="gal-cap__text">{{ img.caption }}</span></figcaption> }
        }
        <span class="gal-counter" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8 7l1.5-2.5h5L16 7" /><circle cx="12" cy="13.5" r="3.2" /></svg>
          {{ index() + 1 }} / {{ images().length }}
        </span>
        <button type="button" class="gal-arrow gal-arrow--l" [disabled]="index() <= 0" (click)="go(-1)" aria-label="Previous image">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <button type="button" class="gal-arrow gal-arrow--r" [disabled]="index() >= images().length - 1" (click)="go(1)" aria-label="Next image">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
      </figure>
      </div>
      @if (images().length <= 12) {
        <div class="gal-thumbs" aria-label="Gallery images">
          @for (img of images(); track img.id; let i = $index) {
            <button
              type="button"
              class="gal-thumb"
              [class.gal-thumb--current]="i === index()"
              [class.gal-thumb--unviewed]="!seen().has(i)"
              (click)="jump(i)"
              [attr.aria-current]="i === index() ? 'true' : null"
              [attr.aria-label]="'Image ' + (i + 1) + (seen().has(i) ? ', viewed' : '')"
            >
              <img class="gal-thumb__img" [src]="img.thumbnail_small_url || img.storage_url" alt="" loading="lazy" (error)="onImageError(img)" />
              <span class="gal-thumb__status" aria-hidden="true">
                @if (seen().has(i)) {
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12" /></svg>
                }
              </span>
              <span class="gal-thumb__num" aria-hidden="true">{{ i + 1 }}</span>
            </button>
          }
        </div>
      } @else {
        <div class="gal-progress" [attr.aria-label]="seen().size + ' of ' + images().length + ' images viewed'">
          <span [style.width.%]="(seen().size / images().length) * 100"></span>
        </div>
      }
    </div>

    @if (zoomOpen()) {
      <!-- OP95: a click on the dark area closes the zoom; Escape does the same (listener in the constructor). -->
      <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events -->
      <div class="gal-lightbox" role="dialog" aria-modal="true" aria-label="Zoomed image" (click)="closeZoom()" (contextmenu)="$event.preventDefault()">
        <button type="button" class="gal-lightbox__close" (click)="closeZoom()" aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
        </button>
        @if (current(); as img) {
          <img
            class="gal-lightbox__img"
            role="button"
            tabindex="0"
            appKeyActivate
            [class.gal-lightbox__img--panning]="panning()"
            [src]="img.storage_url || img.thumbnail_large_url"
            [alt]="img.caption || 'Image ' + (index() + 1)"
            [style.transform]="'translate(' + panX() + 'px, ' + panY() + 'px) scale(' + zoom() + ')'"
            [style.cursor]="zoom() > 1 ? 'grab' : 'zoom-in'"
            (click)="onImgClick($event)"
            (pointerdown)="onPanStart($event)"
            (pointermove)="onPanMove($event)"
            (pointerup)="onPanEnd()"
            (pointercancel)="onPanEnd()"
            (error)="onImageError(img)"
          />
        }
        <div class="gal-lightbox__bar" role="presentation" (click)="$event.stopPropagation()">
          <button type="button" (click)="setZoom(zoom() - 0.5)" [disabled]="zoom() <= 1" aria-label="Zoom out">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7" /><line x1="20.5" y1="20.5" x2="16" y2="16" /><line x1="8" y1="11" x2="14" y2="11" /></svg>
          </button>
          <span class="gal-lightbox__pct">{{ zoomPct() }}%</span>
          <button type="button" (click)="setZoom(zoom() + 0.5)" [disabled]="zoom() >= 4" aria-label="Zoom in">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7" /><line x1="20.5" y1="20.5" x2="16" y2="16" /><line x1="8" y1="11" x2="14" y2="11" /><line x1="11" y1="8" x2="11" y2="14" /></svg>
          </button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; justify-content: center; min-height: 0; }
      /* Gallery panel tinted with the live tenant brand (--brand) instead of the
         fixed rose identity, so it follows each workspace's theme colour. */
      .gal { width: 100%; padding: 20px; border-radius: 16px; background: linear-gradient(160deg, color-mix(in srgb, var(--brand, #ea580c) 12%, #fff) 0%, color-mix(in srgb, var(--brand, #ea580c) 24%, #fff) 55%, color-mix(in srgb, var(--brand, #ea580c) 40%, #fff) 100%); }
      /* Mobile immersive: the lesson stage paints the brand backdrop, so the panel is transparent + full-bleed. */
      .gal--immersive { padding: 8px 4px; border-radius: 0; background: transparent; }
      .gal-figure { position: relative; margin: 0; background: #fff; border-radius: 14px; overflow: hidden; aspect-ratio: 4 / 3; box-shadow: 0 10px 28px rgba(190, 24, 93, 0.18); }
      .gal-figure img { width: 100%; height: 100%; object-fit: cover; display: block; cursor: zoom-in; }
      .gal-counter { position: absolute; top: 12px; left: 12px; display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; background: rgba(190, 24, 93, 0.85); color: #fff; font-size: 0.78rem; font-weight: 700; font-variant-numeric: tabular-nums; backdrop-filter: blur(4px); svg { width: 14px; height: 14px; } }
      .gal-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.92); color: #9d174d; display: grid; place-items: center; cursor: pointer; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.18); svg { width: 20px; height: 20px; } &:disabled { opacity: 0; pointer-events: none; } }
      .gal-arrow--l { left: 12px; }
      .gal-arrow--r { right: 12px; }
      /* Caption is an overlay pinned to the bottom of the image (in front of it), so a
         tall image can't push it out of view. The padding + background live on the outer
         figcaption, while the inner span does the 2-line clamp with NO padding — so the
         overflow clip lands exactly on the line-2 boundary (a padded clamp box would clip
         at its border edge and reveal the top sliver of line 3). (L07 feedback.) */
      .gal-cap { position: absolute; inset: auto 0 0 0; margin: 0; padding: 10px 16px; background: rgba(255, 255, 255, 0.9); color: #831843; font-size: 0.85rem; line-height: 1.4; text-align: center; backdrop-filter: blur(2px); }
      .gal-cap__text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      /* Thumbnail navigation strip (L07): per-image thumb with current ring, dimmed-until-viewed, green viewed-check + number. */
      .gal-thumbs { display: flex; gap: 8px; margin-top: 16px; padding: 2px 2px 6px; overflow-x: auto; justify-content: safe center; }
      .gal-thumb { position: relative; flex-shrink: 0; width: 84px; height: 60px; padding: 0; border: 2.5px solid transparent; border-radius: 9px; overflow: hidden; background: #fff; cursor: pointer; transition: transform 150ms, opacity 150ms; }
      .gal-thumb:hover { transform: translateY(-2px); }
      .gal-thumb__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
      .gal-thumb__num { position: absolute; bottom: 4px; right: 4px; padding: 1px 6px; border-radius: 4px; background: color-mix(in srgb, var(--brand, #ea580c) 82%, #000); color: #fff; font-size: 0.6rem; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
      .gal-thumb__status { position: absolute; top: 4px; left: 4px; width: 16px; height: 16px; border-radius: 999px; display: grid; place-items: center; background: #10b981; color: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); svg { width: 9px; height: 9px; } }
      .gal-thumb--current { border-color: var(--brand, #ea580c); box-shadow: 0 4px 14px color-mix(in srgb, var(--brand, #ea580c) 32%, transparent); }
      .gal-thumb--unviewed { opacity: 0.55; }
      .gal-thumb--unviewed .gal-thumb__status { background: rgba(131, 24, 67, 0.5); }
      .gal-progress { height: 5px; max-width: 320px; margin: 16px auto 0; border-radius: 999px; background: rgba(157, 23, 77, 0.2); overflow: hidden; span { display: block; height: 100%; border-radius: 999px; background: #be185d; transition: width 200ms; } }

      /* Zoom lightbox (L07): tap the image to open a full-screen zoomable view.
         Uses the full-res storage_url; +/- buttons and tap-to-zoom, drag to pan. */
      .gal-lightbox { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(9, 9, 11, 0.97); overflow: hidden; touch-action: none; animation: gal-fade 140ms ease-out; }
      .gal-lightbox__img { max-width: 100%; max-height: 100%; object-fit: contain; transform-origin: center center; transition: transform 130ms ease-out; user-select: none; -webkit-user-drag: none; touch-action: none; }
      .gal-lightbox__img--panning { transition: none; cursor: grabbing; }
      .gal-lightbox__close { position: absolute; top: 16px; right: 16px; width: 42px; height: 42px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.14); color: #fff; display: grid; place-items: center; cursor: pointer; transition: background 150ms; svg { width: 22px; height: 22px; } &:hover { background: rgba(255, 255, 255, 0.26); } }
      .gal-lightbox__bar { position: absolute; bottom: 22px; left: 50%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 4px; padding: 5px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); backdrop-filter: blur(8px); button { width: 36px; height: 36px; border-radius: 999px; border: none; background: transparent; color: #fff; display: grid; place-items: center; cursor: pointer; transition: background 150ms; svg { width: 18px; height: 18px; } &:hover:not(:disabled) { background: rgba(255, 255, 255, 0.18); } &:disabled { opacity: 0.32; cursor: not-allowed; } } }
      .gal-lightbox__pct { min-width: 46px; text-align: center; color: #fff; font-size: 0.8rem; font-weight: 700; font-variant-numeric: tabular-nums; }
      @keyframes gal-fade { from { opacity: 0; } to { opacity: 1; } }

      /* Mobile immersive (L07): fill the lesson stage, vertically center the image,
         and PIN the carousel/progress to the bottom so it stays put regardless of
         the selected image's height or caption (was shifting up/down with it). */
      @media (max-width: 1023px) { /* phone layout covers tablets too (lesson.component.ts) */
        :host { height: 100%; }
        .gal--immersive { flex: 1; min-height: 0; display: flex; flex-direction: column; }
        .gal--immersive .gal-main {
          flex: 1;
          min-height: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
        }
        .gal--immersive .gal-figure { width: 100%; max-height: 100%; margin: 0; }
        .gal--immersive .gal-thumbs,
        .gal--immersive .gal-progress { flex-shrink: 0; margin-top: 12px; }
      }
    `,
  ],
})
export class GalleryViewerComponent {
  readonly content = input.required<GalleryContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly immersive = input(false);
  /** Fresh lesson content when the image links have run out (SEC61). */
  readonly renewContent = input<RenewContent<GalleryContent> | null>(null);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  protected readonly index = signal(0);
  protected readonly seen = signal<Set<number>>(new Set([0]));
  /** The lesson's images, or the same images with renewed links (DEC-76). */
  protected readonly images = linkedSignal(() => byPosition(this.content().images));
  private readonly renewal = new LinkRenewal<GalleryContent>(() => this.renewContent());
  protected readonly current = computed(() => this.images()[this.index()] ?? null);

  // Zoom lightbox state (L07): tap the image to open a full-screen zoomable view.
  protected readonly zoomOpen = signal(false);
  protected readonly zoom = signal(1);
  protected readonly panX = signal(0);
  protected readonly panY = signal(0);
  protected readonly panning = signal(false);
  protected readonly zoomPct = computed(() => Math.round(this.zoom() * 100));

  constructor() {
    // Close the lightbox on Escape.
    if (typeof document !== 'undefined') {
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && this.zoomOpen()) this.closeZoom(); };
      document.addEventListener('keydown', onKey);
      inject(DestroyRef).onDestroy(() => document.removeEventListener('keydown', onKey));
    }

    // Seed carousel position/seen from saved progress. emit() reads seen()/images(),
    // so it MUST be untracked — otherwise navigating (jump() writes seen()) would
    // re-trigger this effect and snap the slide back to the saved position.
    effect(() => {
      const p = this.progress();
      const start = p && 'max_seen' in p ? p.position : 0;
      // OP180: exactly the images the server says were opened (it used to tick every image up to
      // the furthest one, so a jump to the last image ticked the ones in between).
      const seen = new Set<number>(p && 'max_seen' in p ? (p.seen ?? [0]) : [0]);
      seen.add(start);
      this.index.set(start);
      this.seen.set(seen);
      untracked(() => this.emit());
    });
  }
  protected go(d: number): void { this.jump(this.index() + d); }

  /** An image stopped loading: renew the links once; the same image and marks stay. */
  protected onImageError(img: GalleryImage): void {
    void this.renewal.renew().then((fresh) => {
      if (!fresh || !this.images().includes(img)) return;
      this.images.set(byPosition(fresh.images));
    });
  }

  // Swipe-gesture navigation (M4LR-178): drag left → next, right → prev.
  private touchStartX: number | null = null;
  protected onTouchStart(e: TouchEvent): void { this.touchStartX = e.changedTouches[0]?.clientX ?? null; }
  protected onTouchEnd(e: TouchEvent): void {
    if (this.touchStartX === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? this.touchStartX) - this.touchStartX;
    this.touchStartX = null;
    if (Math.abs(dx) < 40) return; // ignore taps / tiny drags
    this.go(dx < 0 ? 1 : -1);
  }
  protected jump(i: number): void {
    const n = Math.max(0, Math.min(this.images().length - 1, i));
    this.index.set(n);
    this.seen.update((s) => { const next = new Set(s); next.add(n); return next; });
    this.emit();
    this.positionSave.emit({ position: n, time_spent_delta_seconds: 3 }); // OP180: the image opened
  }
  private emit(): void {
    const total = this.images().length || 1;
    this.engagementChange.emit((this.seen().size / total) * 100);
  }

  // ---- Zoom lightbox -------------------------------------------------------
  protected openZoom(): void { this.resetZoom(); this.zoomOpen.set(true); }
  protected closeZoom(): void { this.zoomOpen.set(false); this.resetZoom(); }
  private resetZoom(): void { this.zoom.set(1); this.panX.set(0); this.panY.set(0); this.panning.set(false); }
  /** Clamp to 1×–4× in 0.5 steps; recenter the image on each button-zoom step. */
  protected setZoom(z: number): void {
    const n = Math.max(1, Math.min(4, Math.round(z * 2) / 2));
    this.zoom.set(n);
    this.panX.set(0);
    this.panY.set(0);
  }
  /** Tap the image toggles between fit (1×) and 2× — unless it was a drag-pan. */
  protected onImgClick(e: Event): void {
    e.stopPropagation();
    if (this.didPan) { this.didPan = false; return; }
    this.setZoom(this.zoom() > 1 ? 1 : 2);
  }

  // Drag-to-pan while zoomed.
  private panStartX = 0;
  private panStartY = 0;
  private panBaseX = 0;
  private panBaseY = 0;
  private didPan = false;
  protected onPanStart(e: PointerEvent): void {
    if (this.zoom() <= 1) return;
    this.panning.set(true);
    this.didPan = false;
    this.panStartX = e.clientX; this.panStartY = e.clientY;
    this.panBaseX = this.panX(); this.panBaseY = this.panY();
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }
  protected onPanMove(e: PointerEvent): void {
    if (!this.panning()) return;
    const dx = e.clientX - this.panStartX;
    const dy = e.clientY - this.panStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.didPan = true;
    // Clamp so the scaled image can't be dragged past its own edges (no black gap).
    const el = e.target as HTMLElement;
    const box = el.parentElement;
    const s = this.zoom();
    const maxX = box ? Math.max(0, (el.offsetWidth * s - box.clientWidth) / 2) : Infinity;
    const maxY = box ? Math.max(0, (el.offsetHeight * s - box.clientHeight) / 2) : Infinity;
    this.panX.set(Math.max(-maxX, Math.min(maxX, this.panBaseX + dx)));
    this.panY.set(Math.max(-maxY, Math.min(maxY, this.panBaseY + dy)));
  }
  protected onPanEnd(): void { this.panning.set(false); }
}

// src/app/features/learn/lesson/viewers/gallery-viewer.component.ts
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import type { GalleryImage, PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface GalleryContent { images: GalleryImage[] }

/**
 * Image gallery viewer (L07). A carousel with prev/next + a thumbnail strip;
 * engagement = images viewed / total and must reach 100% (view every image).
 */
@Component({
  selector: 'app-gallery-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gal" [class.gal--immersive]="immersive()">
      <div class="gal-main">
      <figure class="gal-figure" (touchstart)="onTouchStart($event)" (touchend)="onTouchEnd($event)">
        @if (current(); as img) {
          <img [src]="img.thumbnail_large_url || img.storage_url" [alt]="img.caption || 'Gallery image ' + (index() + 1)" />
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
      @if (current(); as img) {
        @if (img.caption) { <figcaption class="gal-cap">{{ img.caption }}</figcaption> }
      }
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
              <img class="gal-thumb__img" [src]="img.thumbnail_small_url || img.storage_url" alt="" loading="lazy" />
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
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; justify-content: center; min-height: 0; }
      /* Gallery content identity: rose gradient panel (L07 / design-tokens §3.2 --viewer-gallery-bg). */
      .gal { width: 100%; padding: 20px; border-radius: 16px; background: linear-gradient(160deg, #fce7f3 0%, #fbcfe8 55%, #f9a8d4 100%); }
      /* Mobile immersive: the lesson stage paints the rose backdrop, so the panel is transparent + full-bleed. */
      .gal--immersive { padding: 8px 4px; border-radius: 0; background: transparent; }
      .gal-figure { position: relative; margin: 0; background: #fff; border-radius: 14px; overflow: hidden; aspect-ratio: 4 / 3; box-shadow: 0 10px 28px rgba(190, 24, 93, 0.18); }
      .gal-figure img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .gal-counter { position: absolute; top: 12px; left: 12px; display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; background: rgba(190, 24, 93, 0.85); color: #fff; font-size: 0.78rem; font-weight: 700; font-variant-numeric: tabular-nums; backdrop-filter: blur(4px); svg { width: 14px; height: 14px; } }
      .gal-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.92); color: #9d174d; display: grid; place-items: center; cursor: pointer; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.18); svg { width: 20px; height: 20px; } &:disabled { opacity: 0; pointer-events: none; } }
      .gal-arrow--l { left: 12px; }
      .gal-arrow--r { right: 12px; }
      .gal-cap { margin: 14px auto 0; max-width: 640px; padding: 12px 16px; background: rgba(255, 255, 255, 0.72); border: 1px solid rgba(190, 24, 93, 0.15); border-radius: 12px; font-size: 0.9rem; color: #831843; line-height: 1.5; text-align: center; }
      /* Thumbnail navigation strip (L07): per-image thumb with current ring, dimmed-until-viewed, green viewed-check + number. */
      .gal-thumbs { display: flex; gap: 8px; margin-top: 16px; padding: 2px 2px 6px; overflow-x: auto; justify-content: safe center; }
      .gal-thumb { position: relative; flex-shrink: 0; width: 84px; height: 60px; padding: 0; border: 2.5px solid transparent; border-radius: 9px; overflow: hidden; background: #fff; cursor: pointer; transition: transform 150ms, opacity 150ms; }
      .gal-thumb:hover { transform: translateY(-2px); }
      .gal-thumb__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
      .gal-thumb__num { position: absolute; bottom: 4px; right: 4px; padding: 1px 6px; border-radius: 4px; background: rgba(131, 24, 67, 0.82); color: #fff; font-size: 0.6rem; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
      .gal-thumb__status { position: absolute; top: 4px; left: 4px; width: 16px; height: 16px; border-radius: 999px; display: grid; place-items: center; background: #10b981; color: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); svg { width: 9px; height: 9px; } }
      .gal-thumb--current { border-color: #be185d; box-shadow: 0 4px 14px rgba(190, 24, 93, 0.32); }
      .gal-thumb--unviewed { opacity: 0.55; }
      .gal-thumb--unviewed .gal-thumb__status { background: rgba(131, 24, 67, 0.5); }
      .gal-progress { height: 5px; max-width: 320px; margin: 16px auto 0; border-radius: 999px; background: rgba(157, 23, 77, 0.2); overflow: hidden; span { display: block; height: 100%; border-radius: 999px; background: #be185d; transition: width 200ms; } }

      /* Mobile immersive (L07): fill the lesson stage, vertically center the image,
         and PIN the carousel/progress to the bottom so it stays put regardless of
         the selected image's height or caption (was shifting up/down with it). */
      @media (max-width: 767px) {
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
        .gal--immersive .gal-cap { margin: 0; }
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
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  protected readonly index = signal(0);
  protected readonly seen = signal<Set<number>>(new Set([0]));
  protected readonly images = computed(() => [...this.content().images].sort((a, b) => a.position - b.position));
  protected readonly current = computed(() => this.images()[this.index()] ?? null);

  constructor() {
    // Seed carousel position/seen from saved progress. emit() reads seen()/images(),
    // so it MUST be untracked — otherwise navigating (jump() writes seen()) would
    // re-trigger this effect and snap the slide back to the saved position.
    effect(() => {
      const p = this.progress();
      const start = p && 'max_seen' in p ? p.position : 0;
      const seen = new Set<number>();
      for (let i = 0; i <= (p && 'max_seen' in p ? p.max_seen : 0); i++) seen.add(i);
      seen.add(start);
      this.index.set(start);
      this.seen.set(seen);
      untracked(() => this.emit());
    });
  }
  protected go(d: number): void { this.jump(this.index() + d); }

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
    this.positionSave.emit({ position: n, max_seen: Math.max(...this.seen()), time_spent_delta_seconds: 3 });
  }
  private emit(): void {
    const total = this.images().length || 1;
    this.engagementChange.emit((this.seen().size / total) * 100);
  }
}

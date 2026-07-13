// src/app/features/learn/lesson/viewers/gallery-viewer.component.ts
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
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
      <figure class="gal-figure">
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
        @if (img.caption) {
          <figcaption class="gal-cap">
            <span #cap class="gal-cap-text" [class.gal-cap-text--clamped]="!expanded()">{{ img.caption }}</span>
            @if (capOverflow() || expanded()) {
              <button type="button" class="gal-cap-toggle" (click)="expanded.set(!expanded())">
                {{ expanded() ? 'Read less' : 'Read more' }}
              </button>
            }
          </figcaption>
        }
      }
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
      /* Gallery panel tinted with the live tenant brand (--brand) instead of the
         fixed rose identity, so it follows each workspace's theme colour. */
      .gal { width: 100%; padding: 20px; border-radius: 16px; background: linear-gradient(160deg, color-mix(in srgb, var(--brand, #ea580c) 12%, #fff) 0%, color-mix(in srgb, var(--brand, #ea580c) 24%, #fff) 55%, color-mix(in srgb, var(--brand, #ea580c) 40%, #fff) 100%); }
      /* Mobile immersive: the lesson stage paints the brand backdrop, so the panel is transparent + full-bleed. */
      .gal--immersive { padding: 8px 4px; border-radius: 0; background: transparent; }
      .gal-figure { position: relative; margin: 0; background: #fff; border-radius: 14px; overflow: hidden; aspect-ratio: 4 / 3; box-shadow: 0 10px 28px color-mix(in srgb, var(--brand, #ea580c) 18%, transparent); }
      /* Whole image visible (no crop) — letterboxed within the 4:3 frame. */
      .gal-figure img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .gal-counter { position: absolute; top: 12px; left: 12px; display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; background: color-mix(in srgb, var(--brand, #ea580c) 85%, transparent); color: #fff; font-size: 0.78rem; font-weight: 700; font-variant-numeric: tabular-nums; backdrop-filter: blur(4px); svg { width: 14px; height: 14px; } }
      .gal-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.92); color: color-mix(in srgb, var(--brand, #ea580c) 78%, #000); display: grid; place-items: center; cursor: pointer; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.18); svg { width: 20px; height: 20px; } &:disabled { opacity: 0; pointer-events: none; } }
      .gal-arrow--l { left: 12px; }
      .gal-arrow--r { right: 12px; }
      .gal-cap { margin: 14px auto 0; max-width: 640px; padding: 12px 16px; background: rgba(255, 255, 255, 0.72); border: 1px solid color-mix(in srgb, var(--brand, #ea580c) 18%, transparent); border-radius: 12px; font-size: 0.9rem; color: color-mix(in srgb, var(--brand, #ea580c) 70%, #000); line-height: 1.5; text-align: center; }
      .gal-cap-text { display: block; }
      /* Collapsed caption: show 2 lines, then "Read more" reveals the rest. */
      .gal-cap-text--clamped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
      .gal-cap-toggle { margin-top: 6px; padding: 2px 6px; background: none; border: none; color: var(--brand, #ea580c); font-size: 0.8rem; font-weight: 700; cursor: pointer; }
      .gal-cap-toggle:hover { text-decoration: underline; }
      /* Thumbnail navigation strip (L07): per-image thumb with current ring, dimmed-until-viewed, green viewed-check + number. */
      .gal-thumbs { display: flex; gap: 8px; margin-top: 16px; padding: 2px 2px 6px; overflow-x: auto; justify-content: safe center; }
      .gal-thumb { position: relative; flex-shrink: 0; width: 84px; height: 60px; padding: 0; border: 2.5px solid transparent; border-radius: 9px; overflow: hidden; background: #fff; cursor: pointer; transition: transform 150ms, opacity 150ms; }
      .gal-thumb:hover { transform: translateY(-2px); }
      .gal-thumb__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
      .gal-thumb__num { position: absolute; bottom: 4px; right: 4px; padding: 1px 6px; border-radius: 4px; background: color-mix(in srgb, var(--brand, #ea580c) 82%, #000); color: #fff; font-size: 0.6rem; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
      .gal-thumb__status { position: absolute; top: 4px; left: 4px; width: 16px; height: 16px; border-radius: 999px; display: grid; place-items: center; background: #10b981; color: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); svg { width: 9px; height: 9px; } }
      .gal-thumb--current { border-color: var(--brand, #ea580c); box-shadow: 0 4px 14px color-mix(in srgb, var(--brand, #ea580c) 32%, transparent); }
      .gal-thumb--unviewed { opacity: 0.55; }
      .gal-thumb--unviewed .gal-thumb__status { background: color-mix(in srgb, var(--brand, #ea580c) 50%, transparent); }
      .gal-progress { height: 5px; max-width: 320px; margin: 16px auto 0; border-radius: 999px; background: color-mix(in srgb, var(--brand, #ea580c) 20%, transparent); overflow: hidden; span { display: block; height: 100%; border-radius: 999px; background: var(--brand, #ea580c); transition: width 200ms; } }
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

  /** Caption "Read more" state + whether the (clamped) caption actually overflows 2 lines. */
  protected readonly expanded = signal(false);
  protected readonly capOverflow = signal(false);
  private readonly capEl = viewChild<ElementRef<HTMLElement>>('cap');

  constructor() {
    // Collapse the caption again whenever the visible image changes.
    effect(() => { this.current(); untracked(() => this.expanded.set(false)); });
    // After render, measure the clamped caption: overflow ⇒ show the "Read more" toggle.
    // Only meaningful while collapsed (clamp active); keep the last value when expanded.
    afterRenderEffect(() => {
      const el = this.capEl()?.nativeElement;
      this.current(); // re-measure when the caption text changes
      if (!el) { this.capOverflow.set(false); return; }
      if (!this.expanded()) this.capOverflow.set(el.scrollHeight - el.clientHeight > 1);
    });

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

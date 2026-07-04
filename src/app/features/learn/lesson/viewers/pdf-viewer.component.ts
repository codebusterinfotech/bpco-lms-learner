// src/app/features/learn/lesson/viewers/pdf-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface PdfContent { storage_url: string; page_count: number; thumbnail_url: string }

const ZOOM_MIN = 50;
const ZOOM_MAX = 200;
const ZOOM_STEP = 25;
const PAGE_BASE_WIDTH = 460; // px at 100% (matches L04 mockup .pdf-page)

/**
 * PDF/document viewer (L04 desktop / M04 mobile). Paged navigation; engagement =
 * max_page_reached / page_count and must hit 100% (reach the last page) to mark
 * complete.
 *
 * There is no real PDF rendering engine here (no pdf.js dependency): the page is a
 * simulated placeholder tile. The L04 toolbar is adapted cosmetically on top of it.
 * Genuinely functional controls: prev/next paging (drives engagement), Download
 * (anchor to storage_url) and Fullscreen (Fullscreen API on the viewer container,
 * with a fixed-overlay CSS fallback). Zoom (50–200%) and Fit-to-width visibly
 * resize the placeholder tile but do not affect a real render. Mobile (<=767px)
 * collapses to the M04 treatment: a floating page pill + floating fullscreen
 * button only (no zoom/fit/download row).
 */
@Component({
  selector: 'app-pdf-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pdf" #viewer [class.pdf--fs]="pseudoFs()">

      <!-- ===== TOOLBAR (desktop / L04) ===== -->
      <div class="pdf-toolbar">
        <div class="pdf-pager" role="group" aria-label="Page navigation">
          <button type="button" class="pdf-pager__nav" [disabled]="page() <= 1" (click)="go(-1)" aria-label="Previous page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <span class="pdf-pager__pill">
            <span class="pdf-pager__ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
            </span>
            Page <span class="pdf-pager__num">{{ page() }}</span> of {{ pages() }}
          </span>
          <button type="button" class="pdf-pager__nav" [disabled]="page() >= pages()" (click)="go(1)" aria-label="Next page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
          </button>
        </div>

        <span class="pdf-toolbar__spacer"></span>

        <button type="button" class="pdf-tool-btn" [disabled]="!fit() && zoom() <= 50" (click)="zoomBy(-1)" title="Zoom out" aria-label="Zoom out">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="8" y1="11" x2="14" y2="11" /></svg>
        </button>
        <span class="pdf-zoom" aria-live="polite">{{ fit() ? 'Fit' : zoom() + '%' }}</span>
        <button type="button" class="pdf-tool-btn" [disabled]="!fit() && zoom() >= 200" (click)="zoomBy(1)" title="Zoom in" aria-label="Zoom in">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" /></svg>
        </button>

        <span class="pdf-toolbar__divider"></span>

        <button type="button" class="pdf-tool-btn" [class.pdf-tool-btn--on]="fit()" [attr.aria-pressed]="fit()" (click)="toggleFit()" title="Fit to width" aria-label="Fit to width">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></svg>
        </button>
        <a class="pdf-tool-btn" [href]="content().storage_url" download target="_blank" rel="noopener noreferrer" title="Download PDF" aria-label="Download PDF">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
        </a>
        <button type="button" class="pdf-tool-btn" [attr.aria-pressed]="isFs()" (click)="toggleFullscreen()" [title]="isFs() ? 'Exit fullscreen' : 'Fullscreen'" [attr.aria-label]="isFs() ? 'Exit fullscreen' : 'Fullscreen'">
          @if (isFs()) {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" /></svg>
          }
        </button>
      </div>

      <!-- ===== STAGE (placeholder pages) ===== -->
      <div class="pdf-stage">
        <div class="pdf-scroll">
          <div class="page" [style.--pw]="pageWidth()">
            <span class="page__badge">{{ page() }}</span>
            <div class="ln ln--title"></div>
            <div class="ln ln--full"></div>
            <div class="ln ln--full"></div>
            <div class="ln ln--85"></div>
            <div class="ln ln--gap"></div>
            <div class="ln ln--h2"></div>
            <div class="ln ln--full"></div>
            <div class="ln ln--95"></div>
            <div class="ln ln--full"></div>
            <div class="ln ln--65"></div>
            <div class="ln ln--gap"></div>
            <div class="ln ln--full"></div>
            <div class="ln ln--85"></div>
            <div class="ln ln--50"></div>
            <div class="page__footer">
              <span>PDF document</span>
              <span>{{ page() }} / {{ pages() }}</span>
            </div>
          </div>
        </div>

        <!-- Floating controls (mobile / M04) -->
        <button type="button" class="pdf-float pdf-float--fs" [attr.aria-pressed]="isFs()" (click)="toggleFullscreen()" [attr.aria-label]="isFs() ? 'Exit fullscreen' : 'Open fullscreen'">
          @if (isFs()) {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></svg>
          }
        </button>
        <div class="pdf-float pdf-float--page" role="group" aria-label="Page navigation">
          <button type="button" class="pdf-float__nav" [disabled]="page() <= 1" (click)="go(-1)" aria-label="Previous page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <span class="pdf-float__label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
            {{ page() }} / {{ pages() }}
          </span>
          <button type="button" class="pdf-float__nav" [disabled]="page() >= pages()" (click)="go(1)" aria-label="Next page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host { display: block; }

      /* Viewer card (L04 slate chrome — fixed neutrals stay literal) */
      .pdf { display: flex; flex-direction: column; background: #eef1f5; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.1); }
      .pdf:fullscreen { border-radius: 0; height: 100vh; }
      .pdf--fs { position: fixed; inset: 0; z-index: var(--z-modal, 1000); height: 100vh; width: 100vw; border-radius: 0; }

      /* Toolbar */
      .pdf-toolbar { display: flex; align-items: center; gap: 0.5rem; padding: 0.5625rem 0.875rem; background: #fff; border-bottom: 1px solid #e2e8f0; flex-shrink: 0; }
      .pdf-toolbar__spacer { flex: 1; }
      .pdf-toolbar__divider { width: 1px; height: 18px; background: #e2e8f0; margin: 0 0.1875rem; }

      /* Page-jump / prev-next group */
      .pdf-pager { display: inline-flex; align-items: center; gap: 4px; }
      .pdf-pager__nav { width: 28px; height: 28px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #64748b; display: grid; place-items: center; cursor: pointer; svg { width: 15px; height: 15px; } &:hover:not(:disabled) { background: #f1f5f9; color: #0f172a; } &:disabled { opacity: 0.35; cursor: not-allowed; } }
      .pdf-pager__pill { display: inline-flex; align-items: center; gap: 0.4375rem; padding: 0.3125rem 0.6875rem; background: #f1f5f9; border-radius: 7px; font-size: 0.75rem; color: #64748b; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .pdf-pager__ico { color: #dc2626; display: inline-flex; svg { width: 13px; height: 13px; } }
      .pdf-pager__num { color: #0f172a; font-weight: 700; }

      /* Tool buttons (zoom / fit / download / fullscreen) */
      .pdf-tool-btn { width: 30px; height: 30px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; text-decoration: none; svg { width: 14px; height: 14px; } &:hover:not(:disabled) { background: #f1f5f9; color: #0f172a; } &:disabled { opacity: 0.35; cursor: not-allowed; } }
      /* Active fit toggle uses tenant brand */
      .pdf-tool-btn--on { background: var(--brand-bg, #fff1da); color: var(--brand-dark, #c2410c); border-color: var(--brand-border, #fed7aa); &:hover { background: var(--brand-bg, #fff1da); color: var(--brand-dark, #c2410c); } }
      .pdf-zoom { font-size: 0.6875rem; font-weight: 700; color: #64748b; padding: 0 0.4375rem; min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }

      /* Pages area — position:relative frame; the inner .pdf-scroll scrolls so the
         floating controls stay pinned to the frame (mirrors M04 .content). */
      .pdf-stage { position: relative; height: 560px; background: #eef1f5; flex: 1 1 auto; min-height: 0; }
      .pdf:fullscreen .pdf-stage, .pdf--fs .pdf-stage { height: auto; }
      .pdf-scroll { position: absolute; inset: 0; overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 1.25rem; }
      .pdf-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
      .pdf-scroll::-webkit-scrollbar-track { background: #e2e8f0; }
      .pdf-scroll::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 5px; border: 2px solid #e2e8f0; }

      /* Placeholder page tile (zoom/fit resize it via --pw) */
      .page { position: relative; width: var(--pw, 460px); flex-shrink: 0; aspect-ratio: 3 / 4; background: #fff; border-radius: 4px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.05); padding: 2.5rem 2.75rem; overflow: hidden; transition: width 150ms ease-out; }
      .page__badge { position: absolute; top: -10px; right: -10px; width: 26px; height: 26px; background: #0f172a; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.6875rem; font-weight: 700; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.2); font-variant-numeric: tabular-nums; }

      /* Skeleton text lines */
      .ln { height: 7px; background: #e2e8f0; border-radius: 3px; margin-bottom: 0.5625rem; }
      .ln--title { height: 18px; width: 75%; background: #94a3b8; margin-bottom: 1.25rem; }
      .ln--h2 { height: 12px; width: 45%; background: #64748b; margin-top: 1.25rem; margin-bottom: 0.875rem; border-radius: 2px; }
      .ln--full { width: 100%; }
      .ln--95 { width: 95%; }
      .ln--85 { width: 85%; }
      .ln--65 { width: 65%; }
      .ln--50 { width: 50%; }
      .ln--gap { background: transparent; height: 4px; margin-bottom: 0.625rem; }
      .page__footer { position: absolute; left: 2.75rem; right: 2.75rem; bottom: 1.25rem; padding-top: 0.875rem; border-top: 1px solid #f1f5f9; display: flex; justify-content: space-between; font-size: 0.625rem; color: #94a3b8; }

      /* Floating controls — hidden on desktop, shown on mobile (M04) */
      .pdf-float { display: none; }
      .pdf-float--fs { position: absolute; bottom: 10px; left: 12px; width: 40px; height: 40px; border-radius: 10px; background: rgba(11, 18, 32, 0.82); backdrop-filter: blur(6px); color: #fff; border: 1px solid rgba(255, 255, 255, 0.15); align-items: center; justify-content: center; cursor: pointer; padding: 0; z-index: 5; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22); svg { width: 16px; height: 16px; } }
      .pdf-float--page { position: absolute; bottom: 12px; right: 12px; align-items: center; gap: 2px; padding: 0.25rem 0.3125rem; background: rgba(11, 18, 32, 0.82); backdrop-filter: blur(6px); border-radius: 8px; z-index: 5; }
      .pdf-float__nav { width: 26px; height: 26px; border-radius: 6px; border: none; background: transparent; color: #fff; display: grid; place-items: center; cursor: pointer; padding: 0; svg { width: 13px; height: 13px; } &:disabled { opacity: 0.35; cursor: not-allowed; } }
      .pdf-float__label { display: inline-flex; align-items: center; gap: 0.375rem; color: #fff; font-size: 0.625rem; font-weight: 700; letter-spacing: 0.03em; font-variant-numeric: tabular-nums; padding: 0 0.1875rem; white-space: nowrap; svg { width: 11px; height: 11px; } }

      /* ===== Mobile (M04): floating pill + fullscreen only ===== */
      @media (max-width: 767px) {
        .pdf { border-radius: 12px; }
        .pdf-toolbar { display: none; }
        .pdf-stage { height: 420px; background: #ece7dd; }
        .pdf-scroll { padding: 0.875rem; }
        /* Force full-bleed paper regardless of desktop zoom state */
        .page { width: 100%; background: #fdfbf6; border: 1px solid #d6cfbf; }
        .pdf-float { display: flex; }
      }
    `,
  ],
})
export class PdfViewerComponent {
  readonly content = input.required<PdfContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly viewer = viewChild.required<ElementRef<HTMLElement>>('viewer');

  protected readonly page = signal(1);
  protected readonly maxPage = signal(1);
  protected readonly pages = computed(() => this.content().page_count || 1);

  // Toolbar view state (placeholder-only controls).
  protected readonly zoom = signal(100);
  protected readonly fit = signal(false);
  protected readonly nativeFs = signal(false);
  protected readonly pseudoFs = signal(false);
  protected readonly isFs = computed(() => this.nativeFs() || this.pseudoFs());
  protected readonly pageWidth = computed(() =>
    this.fit() ? '100%' : `${Math.round((PAGE_BASE_WIDTH * this.zoom()) / 100)}px`,
  );

  private readonly onFsChange = () => {
    const active = document.fullscreenElement === this.viewer().nativeElement;
    this.nativeFs.set(active);
    if (active) this.pseudoFs.set(false);
  };

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', this.onFsChange);
      this.destroyRef.onDestroy(() => document.removeEventListener('fullscreenchange', this.onFsChange));
    }
    // Seed page/max-page from saved progress. emit() reads maxPage()/pages(), so it
    // MUST be untracked — else paging (go() writes page()/maxPage()) would re-trigger
    // this effect and snap back to the saved page.
    effect(() => {
      const p = this.progress();
      if (p && 'max_page_reached' in p) {
        this.page.set(p.last_page || 1);
        this.maxPage.set(p.max_page_reached || 1);
        untracked(() => this.emit());
      }
    });
  }

  protected go(d: number): void {
    const n = Math.max(1, Math.min(this.pages(), this.page() + d));
    this.page.set(n);
    if (n > this.maxPage()) this.maxPage.set(n);
    this.emit();
    this.positionSave.emit({ last_page: n, max_page_reached: this.maxPage(), time_spent_delta_seconds: 3 });
  }

  /** Zoom the placeholder tile (cosmetic). Stepping exits fit-to-width. */
  protected zoomBy(dir: number): void {
    this.fit.set(false);
    this.zoom.update((z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z + dir * ZOOM_STEP)));
  }

  protected toggleFit(): void {
    this.fit.update((v) => !v);
  }

  /** Fullscreen the whole viewer via the Fullscreen API; fall back to a fixed
   *  CSS overlay when the API is unavailable or rejects. */
  protected toggleFullscreen(): void {
    if (this.pseudoFs()) { this.pseudoFs.set(false); return; }

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.();
      return;
    }

    const el = this.viewer().nativeElement;
    if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => this.pseudoFs.set(true));
    } else {
      this.pseudoFs.set(true);
    }
  }

  private emit(): void { this.engagementChange.emit((this.maxPage() / this.pages()) * 100); }
}

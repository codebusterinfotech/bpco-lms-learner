// src/app/features/learn/lesson/viewers/pdf-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

/** Whole `pdfjs-dist` module surface, resolved from the dynamic import. */
type Pdfjs = Awaited<typeof import('pdfjs-dist')>;

interface PdfContent { storage_url: string; page_count: number; thumbnail_url: string }

const ZOOM_MIN = 50;
const ZOOM_MAX = 200;
const ZOOM_STEP = 25;
const PAGE_BASE_WIDTH = 460; // CSS px at 100% zoom (matches L04 mockup .pdf-page)
const DPR_CAP = 2; // cap devicePixelRatio so huge/retina pages don't blow up canvas memory

/**
 * PDF/document viewer (L04 desktop / M04 mobile). Paged navigation; engagement =
 * max_page_reached / page_count and must hit 100% (reach the last page) to mark
 * complete.
 *
 * The current page is rendered for real with pdf.js (pdfjs-dist), drawn to a
 * <canvas> at devicePixelRatio for crispness. pdf.js is loaded via a dynamic
 * import() so it stays out of the lesson bundle for non-PDF lessons, and the
 * document is fetched same-origin behind the authed media API (withCredentials
 * sends the session cookie). Zoom (50–200%) and Fit-to-width genuinely re-scale
 * the render; Download (anchor to storage_url) and Fullscreen (Fullscreen API on
 * the viewer container, with a fixed-overlay CSS fallback) behave as before. On
 * mobile (<=767px) the toolbar collapses to the M04 treatment — a floating page
 * pill + floating fullscreen button — and the page always renders fit-to-width.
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

      <!-- ===== STAGE (real pdf.js canvas) ===== -->
      <div class="pdf-stage">
        <div class="pdf-scroll" #scroll>
          <div class="pdf-doc" [class.pdf-doc--hidden]="errored()">
            <canvas #canvas class="pdf-canvas"></canvas>
            <span class="page__badge">{{ page() }}</span>
          </div>

          @if (errored()) {
            <div class="pdf-error" role="alert">
              <span class="pdf-error__ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="14" x2="15" y2="14" /></svg>
              </span>
              <p class="pdf-error__msg">We couldn't display this PDF.</p>
              <a class="pdf-error__dl" [href]="content().storage_url" download target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                Download PDF
              </a>
            </div>
          }
        </div>

        @if (loading() && !errored()) {
          <div class="pdf-overlay" aria-live="polite" aria-busy="true">
            <span class="pdf-spinner" aria-hidden="true"></span>
            <span class="u-sr-only">Loading PDF…</span>
          </div>
        }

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
      .u-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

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
         floating controls + loading overlay stay pinned to the frame (M04 .content). */
      .pdf-stage { position: relative; height: 560px; background: #eef1f5; flex: 1 1 auto; min-height: 0; }
      .pdf:fullscreen .pdf-stage, .pdf--fs .pdf-stage { height: auto; }
      .pdf-scroll { position: absolute; inset: 0; overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 1.25rem; }
      .pdf-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
      .pdf-scroll::-webkit-scrollbar-track { background: #e2e8f0; }
      .pdf-scroll::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 5px; border: 2px solid #e2e8f0; }

      /* Rendered page — the canvas is sized in JS (px width from zoom/fit), the
         wrapper shrink-wraps it so the page badge can pin to the paper corner. */
      .pdf-doc { position: relative; flex-shrink: 0; line-height: 0; max-width: 100%; }
      .pdf-doc--hidden { display: none; }
      .pdf-canvas { display: block; max-width: 100%; height: auto; background: #fff; border-radius: 4px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.05); }
      .page__badge { position: absolute; top: -10px; right: -10px; width: 26px; height: 26px; background: #0f172a; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.6875rem; font-weight: 700; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.2); font-variant-numeric: tabular-nums; }

      /* Loading overlay (doc load / page render) */
      .pdf-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(238, 241, 245, 0.55); z-index: 4; pointer-events: none; }
      .pdf-spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid rgba(100, 116, 139, 0.25); border-top-color: #64748b; animation: pdf-spin 0.8s linear infinite; }
      @keyframes pdf-spin { to { transform: rotate(360deg); } }

      /* Error fallback — keeps a Download link so the user can still open the file */
      .pdf-error { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 0.875rem; max-width: 340px; padding: 2rem 1rem; text-align: center; }
      .pdf-error__ico { color: #94a3b8; svg { width: 46px; height: 46px; } }
      .pdf-error__msg { font-size: 0.875rem; font-weight: 600; color: #475569; line-height: 1.5; }
      .pdf-error__dl { display: inline-flex; align-items: center; gap: 0.4375rem; padding: 0.5rem 0.875rem; border-radius: 8px; background: var(--brand, #ea580c); color: #fff; font-size: 0.8125rem; font-weight: 700; text-decoration: none; svg { width: 15px; height: 15px; } &:hover { filter: brightness(0.95); } }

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
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');

  protected readonly page = signal(1);
  protected readonly maxPage = signal(1);
  protected readonly pages = computed(() => this.content().page_count || 1);

  // Toolbar view state.
  protected readonly zoom = signal(100);
  protected readonly fit = signal(false);
  protected readonly nativeFs = signal(false);
  protected readonly pseudoFs = signal(false);
  protected readonly isFs = computed(() => this.nativeFs() || this.pseudoFs());

  // Render lifecycle state.
  protected readonly loading = signal(true);
  protected readonly errored = signal(false);
  /** Mirrors the <=767px breakpoint: mobile always renders fit-to-width. */
  protected readonly mobile = signal(false);
  /** Bumped on resize (while fit/mobile) to re-run the render effect. */
  private readonly viewportTick = signal(0);

  private readonly isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  // pdf.js is imported lazily so it never lands in the lesson chunk for non-PDF
  // lessons. Loaded once; the worker is wired up the first time.
  private pdfjsPromise: Promise<Pdfjs> | null = null;
  private docPromise: Promise<PDFDocumentProxy> | null = null;
  private docUrl: string | null = null;
  private doc: PDFDocumentProxy | null = null;
  private renderTask: RenderTask | null = null;
  private renderSeq = 0;

  private readonly onFsChange = (): void => {
    const active = document.fullscreenElement === this.viewer().nativeElement;
    this.nativeFs.set(active);
    if (active) this.pseudoFs.set(false);
  };

  constructor() {
    if (this.isBrowser) {
      document.addEventListener('fullscreenchange', this.onFsChange);

      // Track the mobile breakpoint so the render effect can force fit-to-width
      // (the mobile treatment hides the zoom/fit toolbar).
      const mq = window.matchMedia('(max-width: 767px)');
      this.mobile.set(mq.matches);
      const onMq = (e: MediaQueryListEvent): void => this.mobile.set(e.matches);
      mq.addEventListener('change', onMq);

      // Re-render fit/mobile pages when the container width changes (debounced).
      let resizeTimer: ReturnType<typeof setTimeout> | null = null;
      const onResize = (): void => {
        if (!untracked(() => this.fit() || this.mobile())) return;
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => this.viewportTick.update((v) => v + 1), 150);
      };
      window.addEventListener('resize', onResize);

      this.destroyRef.onDestroy(() => {
        document.removeEventListener('fullscreenchange', this.onFsChange);
        mq.removeEventListener('change', onMq);
        window.removeEventListener('resize', onResize);
        if (resizeTimer) clearTimeout(resizeTimer);
        this.cancelRender();
        // Tear down the document; pdf.js owns the worker (via workerSrc) and
        // reclaims it, so there is no worker thread for us to terminate here.
        const doc = this.doc;
        this.doc = null;
        Promise.resolve(doc?.destroy()).catch(() => undefined);
      });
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

    // Render the current page whenever the source, page, zoom, or fit changes (and
    // when the canvas becomes available). All signal reads stay synchronous so the
    // effect tracks them; the async render() receives their captured values.
    effect(() => {
      const canvasRef = this.canvas();
      const url = this.content().storage_url;
      const n = this.page();
      const z = this.zoom();
      const useFit = this.fit() || this.mobile();
      this.viewportTick(); // dependency: resize while fit/mobile
      if (!this.isBrowser || !canvasRef) return;
      void this.render(canvasRef.nativeElement, url, n, z, useFit);
    });
  }

  protected go(d: number): void {
    const n = Math.max(1, Math.min(this.pages(), this.page() + d));
    this.page.set(n);
    if (n > this.maxPage()) this.maxPage.set(n);
    this.emit();
    this.positionSave.emit({ last_page: n, max_page_reached: this.maxPage(), time_spent_delta_seconds: 3 });
  }

  /** Zoom the rendered page. Stepping exits fit-to-width. */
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

  // ---- pdf.js rendering ------------------------------------------------------

  /** Lazy-load pdf.js once and point it at the worker. The worker ships as a
   *  static asset (copied via angular.json from node_modules/pdfjs-dist/build),
   *  served at <base>/pdf.worker.min.mjs. Using `workerSrc` with a base-href-safe
   *  URL resolves identically in the esbuild production build AND the Vite dev
   *  server — the previous `new Worker(new URL('../../../node_modules/...'))` form
   *  only resolved in the prod builder and broke `ng serve` (it could not resolve
   *  the relative node_modules path). pdf.js owns the worker lifecycle. */
  private loadPdfjs(): Promise<Pdfjs> {
    return (this.pdfjsPromise ??= import('pdfjs-dist').then(async (pdfjs) => {
      const workerUrl = new URL('pdf.worker.min.mjs', document.baseURI).href;
      // Some static hosts (e.g. an Nginx without an `.mjs` mime mapping) serve the
      // worker as `application/octet-stream`, which the browser rejects for a
      // module worker under strict MIME checking — pdf.js then falls back to a
      // fake main-thread worker that fails to render. Re-fetch the worker and wrap
      // it in a Blob with a correct JS MIME so it loads regardless of the server's
      // `.mjs` content-type. Falls back to the direct URL if the fetch fails.
      try {
        const res = await fetch(workerUrl);
        if (res.ok) {
          const blob = await res.blob();
          const jsBlob = blob.type.includes('javascript')
            ? blob
            : new Blob([await blob.arrayBuffer()], { type: 'text/javascript' });
          pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(jsBlob);
          return pdfjs;
        }
      } catch {
        // Network/CSP failure — fall through to the plain URL below.
      }
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      return pdfjs;
    }));
  }

  /** Load the PDFDocumentProxy once per storage_url (withCredentials sends the
   *  auth cookie — the media sits behind the same-origin authed API). */
  private ensureDoc(url: string): Promise<PDFDocumentProxy> {
    if (this.docUrl === url && this.docPromise) return this.docPromise;
    this.docUrl = url;
    this.docPromise = this.loadPdfjs()
      .then((pdfjs) => pdfjs.getDocument({ url, withCredentials: true }).promise)
      .then((doc) => (this.doc = doc));
    return this.docPromise;
  }

  private async render(canvas: HTMLCanvasElement, url: string, n: number, zoom: number, useFit: boolean): Promise<void> {
    const seq = ++this.renderSeq;
    // Cancel any in-flight render before touching the shared canvas (rapid paging/zoom).
    this.cancelRender();
    this.errored.set(false);
    this.loading.set(true);
    try {
      const doc = await this.ensureDoc(url);
      if (seq !== this.renderSeq) return; // superseded
      const page = await doc.getPage(Math.max(1, Math.min(n, doc.numPages)));
      if (seq !== this.renderSeq) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas context unavailable');

      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      const base = page.getViewport({ scale: 1 });
      const cssWidth = Math.max(1, useFit ? this.containerWidth() : (PAGE_BASE_WIDTH * zoom) / 100);
      const scale = cssWidth / base.width;
      const viewport = page.getViewport({ scale: scale * dpr });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${viewport.height / dpr}px`;

      const task = page.render({ canvasContext: ctx, viewport });
      this.renderTask = task;
      await task.promise;
      if (seq !== this.renderSeq) return;
      this.renderTask = null;
      this.loading.set(false);
    } catch (err) {
      // A cancelled render (superseded by a newer page/zoom) is expected — ignore it.
      if (seq !== this.renderSeq || this.isCancel(err)) return;
      this.renderTask = null;
      this.errored.set(true);
      this.loading.set(false);
    }
  }

  private cancelRender(): void {
    if (this.renderTask) {
      try { this.renderTask.cancel(); } catch { /* already settled */ }
      this.renderTask = null;
    }
  }

  private isCancel(err: unknown): boolean {
    return !!err && typeof err === 'object' && (err as { name?: string }).name === 'RenderingCancelledException';
  }

  /** Available render width inside the scroll frame (client width minus padding). */
  private containerWidth(): number {
    const el = this.scroll()?.nativeElement;
    if (!el) return PAGE_BASE_WIDTH;
    const cs = getComputedStyle(el);
    const pad = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
    const w = el.clientWidth - pad;
    return w > 1 ? w : PAGE_BASE_WIDTH;
  }

  private emit(): void { this.engagementChange.emit((this.maxPage() / this.pages()) * 100); }
}

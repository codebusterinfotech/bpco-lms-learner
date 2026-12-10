// src/app/features/learn/lesson/viewers/pdf-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, output, signal, untracked, viewChild, viewChildren } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { LinkRenewal, type RenewContent } from './link-renewal';

/** Whole `pdfjs-dist` module surface, resolved from the dynamic import. */
type Pdfjs = Awaited<typeof import('pdfjs-dist')>;

interface PdfContent { storage_url: string; page_count: number; thumbnail_url: string }

const ZOOM_MIN = 50;
const ZOOM_MAX = 200;
const ZOOM_STEP = 25;
const PAGE_BASE_WIDTH = 460; // CSS px at 100% zoom (matches L04 mockup .pdf-page)
const DPR_CAP = 2; // cap devicePixelRatio so huge/retina pages don't blow up canvas memory
// Placeholder aspect (height/width) used to reserve height for not-yet-painted
// continuous pages BEFORE the real page-1 ratio is sampled — US Letter portrait.
// Without a reserved height every wrapper would collapse to the top and the
// IntersectionObserver would intersect (and paint) every page at once.
const FALLBACK_ASPECT = 1.294;

/**
 * PDF/document viewer (L04 desktop / M04 mobile). Engagement =
 * max_page_reached / page_count and must hit 100% (reach the last page) to mark
 * complete.
 *
 * Two view modes: CONTINUOUS scroll (default — all pages stacked, lazily painted
 * as they scroll into view) and PAGED (single page at a time, the verified
 * fallback). Pages are rendered for real with pdf.js (pdfjs-dist), drawn to a
 * <canvas> at devicePixelRatio for crispness. pdf.js is loaded via a dynamic
 * import() so it stays out of the lesson bundle for non-PDF lessons. The document
 * comes from a signed CDN link (SEC61), or from the authed same-origin media API
 * without the CDN (then withCredentials sends the session cookie). A link that runs
 * out mid-lesson is renewed quietly (DEC-76). No download and no right-click menu
 * on the pages (LF31). Zoom (50–200%) and Fit-to-width genuinely re-scale the
 * render; Fullscreen (Fullscreen API on the viewer container, with a fixed-overlay
 * CSS fallback) behaves as before. On
 * mobile (<=1023px, the lesson page's phone layout) the toolbar collapses to the M04 treatment — a floating page
 * pill + floating fullscreen button — and pages always render fit-to-width.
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

        <button type="button" class="pdf-tool-btn" [class.pdf-tool-btn--on]="viewMode() === 'continuous'" [attr.aria-pressed]="viewMode() === 'continuous'" (click)="toggleViewMode()" [title]="viewMode() === 'continuous' ? 'Single page' : 'Continuous scroll'" [attr.aria-label]="viewMode() === 'continuous' ? 'Single page' : 'Continuous scroll'">
          @if (viewMode() === 'continuous') {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="3" width="14" height="7" rx="1.5" /><rect x="5" y="14" width="14" height="7" rx="1.5" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="4" width="14" height="16" rx="1.5" /></svg>
          }
        </button>
        <button type="button" class="pdf-tool-btn" [class.pdf-tool-btn--on]="fit()" [attr.aria-pressed]="fit()" (click)="toggleFit()" title="Fit to width" aria-label="Fit to width">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></svg>
        </button>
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
        <div class="pdf-scroll" #scroll (contextmenu)="$event.preventDefault()">
          @if (viewMode() === 'continuous') {
            <!-- One paper block per page; painted lazily as they scroll into view.
                 min-height reserves space (uniform-page assumption) so the
                 scrollbar stays stable before a page paints. -->
            @for (p of pageList(); track p) {
              <div class="pdf-doc pdf-doc--cont" [style.min-height.px]="placeholderMinH()">
                <canvas #pageCanvas [attr.data-page]="p" class="pdf-canvas"></canvas>
                <span class="page__badge">{{ p }}</span>
              </div>
            }
          } @else {
            <div class="pdf-doc" [class.pdf-doc--hidden]="errored()">
              <canvas #canvas class="pdf-canvas"></canvas>
              <span class="page__badge">{{ page() }}</span>
            </div>
          }

          @if (errored()) {
            <div class="pdf-error" role="alert">
              <span class="pdf-error__ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="14" x2="15" y2="14" /></svg>
              </span>
              <p class="pdf-error__msg">This PDF could not be shown. Please reload the page, or contact your admin.</p>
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

      /* Tool buttons (zoom / fit / view-mode / download / fullscreen) */
      .pdf-tool-btn { width: 30px; height: 30px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; text-decoration: none; svg { width: 14px; height: 14px; } &:hover:not(:disabled) { background: #f1f5f9; color: #0f172a; } &:disabled { opacity: 0.35; cursor: not-allowed; } }
      /* Active toggle (fit / continuous) uses tenant brand */
      .pdf-tool-btn--on { background: var(--brand-bg, #fff1da); color: var(--brand-dark, #c2410c); border-color: var(--brand-border, #fed7aa); &:hover { background: var(--brand-bg, #fff1da); color: var(--brand-dark, #c2410c); } }
      .pdf-zoom { font-size: 0.6875rem; font-weight: 700; color: #64748b; padding: 0 0.4375rem; min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }

      /* Pages area — position:relative frame; the inner .pdf-scroll scrolls so the
         floating controls + loading overlay stay pinned to the frame (M04 .content). */
      .pdf-stage { position: relative; height: 560px; background: #eef1f5; flex: 1 1 auto; min-height: 0; }
      /* Fullscreen: the stage's only in-flow content is the absolutely-positioned
         .pdf-scroll, so its flex-basis is ~0 and flex-grow fills (100vh - toolbar);
         that gives the absolute .pdf-scroll a bounded height to scroll the stacked
         continuous list within (rather than growing the whole viewer). */
      .pdf:fullscreen .pdf-stage, .pdf--fs .pdf-stage { height: auto; }
      .pdf-scroll { position: absolute; inset: 0; overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 1.25rem; }
      .pdf-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
      .pdf-scroll::-webkit-scrollbar-track { background: #e2e8f0; }
      .pdf-scroll::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 5px; border: 2px solid #e2e8f0; }

      /* Rendered page — the canvas is sized in JS (px width from zoom/fit), the
         wrapper shrink-wraps it so the page badge can pin to the paper corner. */
      .pdf-doc { position: relative; flex-shrink: 0; line-height: 0; max-width: 100%; }
      .pdf-doc--hidden { display: none; }
      /* Continuous scroll: stack one paper block per page with a gap between them. */
      .pdf-doc--cont { display: block; margin: 0 auto var(--space-4, 1rem); }
      .pdf-doc--cont:last-child { margin-bottom: 0; }
      .pdf-canvas { display: block; max-width: 100%; height: auto; background: #fff; border-radius: 4px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.05); }
      .page__badge { position: absolute; top: -10px; right: -10px; width: 26px; height: 26px; background: #0f172a; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.6875rem; font-weight: 700; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.2); font-variant-numeric: tabular-nums; }

      /* Loading overlay (doc load / page render) */
      .pdf-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(238, 241, 245, 0.55); z-index: 4; pointer-events: none; }
      .pdf-spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid rgba(100, 116, 139, 0.25); border-top-color: #64748b; animation: pdf-spin 0.8s linear infinite; }
      @keyframes pdf-spin { to { transform: rotate(360deg); } }

      /* Error fallback: a message only, no download (LF31) */
      .pdf-error { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 0.875rem; max-width: 340px; padding: 2rem 1rem; text-align: center; }
      .pdf-error__ico { color: #94a3b8; svg { width: 46px; height: 46px; } }
      .pdf-error__msg { font-size: 0.875rem; font-weight: 600; color: #475569; line-height: 1.5; }

      /* Floating controls — hidden on desktop, shown on mobile (M04) */
      .pdf-float { display: none; }
      .pdf-float--fs { position: absolute; bottom: 10px; left: 12px; width: 40px; height: 40px; border-radius: 10px; background: rgba(11, 18, 32, 0.82); backdrop-filter: blur(6px); color: #fff; border: 1px solid rgba(255, 255, 255, 0.15); align-items: center; justify-content: center; cursor: pointer; padding: 0; z-index: 5; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22); svg { width: 16px; height: 16px; } }
      .pdf-float--page { position: absolute; bottom: 12px; right: 12px; align-items: center; gap: 2px; padding: 0.25rem 0.3125rem; background: rgba(11, 18, 32, 0.82); backdrop-filter: blur(6px); border-radius: 8px; z-index: 5; }
      .pdf-float__nav { width: 26px; height: 26px; border-radius: 6px; border: none; background: transparent; color: #fff; display: grid; place-items: center; cursor: pointer; padding: 0; svg { width: 13px; height: 13px; } &:disabled { opacity: 0.35; cursor: not-allowed; } }
      .pdf-float__label { display: inline-flex; align-items: center; gap: 0.375rem; color: #fff; font-size: 0.625rem; font-weight: 700; letter-spacing: 0.03em; font-variant-numeric: tabular-nums; padding: 0 0.1875rem; white-space: nowrap; svg { width: 11px; height: 11px; } }

      /* ===== Mobile (M04): floating pill + fullscreen only ===== */
      @media (max-width: 1023px) { /* phone layout covers tablets too (lesson.component.ts) */
        /* Fill the lesson's mobile content region instead of a fixed 420px box, so
           the scroll area reaches the action row (no dead space below the page).
           :host takes 100% of the definite-height .lm-stage; .pdf flex-fills :host
           (flex, not height, so it doesn't fight .pdf--fs / :fullscreen height:100vh);
           .pdf-stage then flex-grows to fill .pdf. */
        :host { display: flex; flex-direction: column; height: 100%; }
        .pdf { border-radius: 12px; flex: 1; min-height: 0; }
        .pdf-toolbar { display: none; }
        .pdf-stage { height: auto; background: #ece7dd; }
        .pdf-scroll { padding: 0.875rem; }
        .pdf-float { display: flex; }
      }
    `,
  ],
})
export class PdfViewerComponent {
  readonly content = input.required<PdfContent>();
  readonly progress = input<ProgressPayload | null>(null);
  /** Fresh lesson content when the file link has run out (SEC61). */
  readonly renewContent = input<RenewContent<PdfContent> | null>(null);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly destroyRef = inject(DestroyRef);
  /** The file link in use: the lesson's, or a renewed one (DEC-76). */
  private readonly src = linkedSignal(() => this.content().storage_url);
  private readonly renewal = new LinkRenewal<PdfContent>(() => this.renewContent());
  private readonly viewer = viewChild.required<ElementRef<HTMLElement>>('viewer');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');
  /** Per-page canvases in continuous mode (one per `.pdf-doc--cont`). */
  private readonly pageCanvases = viewChildren<ElementRef<HTMLCanvasElement>>('pageCanvas');

  protected readonly page = signal(1);
  protected readonly maxPage = signal(1);
  protected readonly pages = computed(() => this.content().page_count || 1);
  /** 1..pages, drives the continuous @for. */
  protected readonly pageList = computed(() => Array.from({ length: this.pages() }, (_, i) => i + 1));

  /** CONTINUOUS scroll (default) vs PAGED (single-page fallback). */
  protected readonly viewMode = signal<'continuous' | 'paged'>('continuous');

  // Toolbar view state.
  protected readonly zoom = signal(100);
  protected readonly fit = signal(false);
  protected readonly nativeFs = signal(false);
  protected readonly pseudoFs = signal(false);
  protected readonly isFs = computed(() => this.nativeFs() || this.pseudoFs());

  // Render lifecycle state.
  protected readonly loading = signal(true);
  protected readonly errored = signal(false);
  /** Mirrors the lesson page's <=1023px phone layout: mobile always renders fit-to-width. */
  protected readonly mobile = signal(false);
  /** Bumped on resize (while fit/mobile) to re-run render + resize the placeholders. */
  private readonly viewportTick = signal(0);
  /** Page aspect ratio (height/width) sampled from page 1; uniform-page assumption. */
  private readonly pageAspect = signal<number | null>(null);

  /** Reserved height (px) for a not-yet-painted continuous page: sampled (or
   *  fallback) aspect ratio × the current display width. Corrected once the real
   *  ratio is known; a rendered canvas overrides it via its own height. */
  protected readonly placeholderMinH = computed(() => {
    this.viewportTick(); // recompute on resize (fit width tracks the container)
    const ar = this.pageAspect() ?? FALLBACK_ASPECT;
    const useFit = this.fit() || this.mobile();
    const w = useFit ? this.containerWidth() : (PAGE_BASE_WIDTH * this.zoom()) / 100;
    return Math.round(w * ar);
  });

  private readonly isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  // pdf.js is imported lazily so it never lands in the lesson chunk for non-PDF
  // lessons. Loaded once; the worker is wired up the first time.
  private pdfjsPromise: Promise<Pdfjs> | null = null;
  private docPromise: Promise<PDFDocumentProxy> | null = null;
  private docUrl: string | null = null;
  private doc: PDFDocumentProxy | null = null;

  /** In-flight render tasks keyed by page number so a scroll/zoom cancels only
   *  the affected page's task (not every page). */
  private readonly renderTasks = new Map<number, RenderTask>();
  /** Pages already painted at the CURRENT zoom/fit scale (cleared on scale change). */
  private readonly rendered = new Set<number>();

  /** Continuous-mode observer (pre-render band) + its wrapper→page lookup. */
  private io: IntersectionObserver | null = null;
  private readonly wrapPage = new Map<Element, number>();
  private boundScrollEl: HTMLElement | null = null;
  private rafPending = false;
  /** One-shot guard: jump to the saved page after continuous pages first mount. */
  private seededScroll = false;
  /** OP206: the saved page to reopen at, kept apart from page(): the page tracker sets page() to 1
   *  (the most visible page) before the one-time scroll runs, so reading page() there always
   *  reopened the PDF at page 1. */
  private seedTarget = 1;
  /** OP253: the jump to a saved page is still to come. Until then the page tracker keeps the saved
   *  page on show; it used to show page 1 (on screen while loading) for about half a second. */
  private jumpPending = false;

  private readonly onFsChange = (): void => {
    const active = document.fullscreenElement === this.viewer().nativeElement;
    this.nativeFs.set(active);
    if (active) this.pseudoFs.set(false);
  };

  constructor() {
    if (this.isBrowser) {
      document.addEventListener('fullscreenchange', this.onFsChange);

      // Track the mobile breakpoint so rendering can force fit-to-width (the
      // mobile treatment hides the zoom/fit toolbar).
      const mq = window.matchMedia('(max-width: 1023px)');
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
        this.io?.disconnect();
        this.io = null;
        if (this.boundScrollEl) { this.boundScrollEl.removeEventListener('scroll', this.onScroll); this.boundScrollEl = null; }
        this.cancelAllRenders();
        // Tear down the document; pdf.js owns the worker (via workerSrc) and
        // reclaims it, so there is no worker thread for us to terminate here.
        const doc = this.doc;
        this.doc = null;
        Promise.resolve(doc?.destroy()).catch(() => undefined);
      });
    }

    // Seed page/max-page from saved progress. emit() reads maxPage()/pages(), so it
    // MUST be untracked — else paging (go()/IO writing page()/maxPage()) would
    // re-trigger this effect and snap back to the saved page.
    effect(() => {
      const p = this.progress();
      if (p && 'max_page_reached' in p) {
        this.page.set(p.last_page || 1);
        this.seedTarget = p.last_page || 1; // OP206
        this.jumpPending = !this.seededScroll && this.seedTarget > 1; // OP253
        this.maxPage.set(p.max_page_reached || 1);
        untracked(() => this.emit());
      }
    });

    // PAGED render: render the current page into the single #canvas whenever the
    // source, page, zoom, or fit changes. Continuous mode paints via the IO/scroll
    // handlers, so short-circuit before reading canvas()/page()/zoom() to avoid
    // churning this effect on every scroll tick.
    effect(() => {
      if (this.viewMode() !== 'paged') return;
      const canvasRef = this.canvas();
      const url = this.src();
      const n = this.page();
      const z = this.zoom();
      const useFit = this.fit() || this.mobile();
      this.viewportTick(); // dependency: resize while fit/mobile
      if (!this.isBrowser || !canvasRef) return;
      void this.renderPaged(canvasRef.nativeElement, n, z, useFit, url);
    });

    // CONTINUOUS setup: (re)build the IntersectionObserver whenever the mode flips
    // or the page list (re)mounts. Kept separate from scale-invalidation so
    // zoom/fit changes don't rebuild the observer.
    effect(() => {
      const mode = this.viewMode();
      const canvases = this.pageCanvases();
      if (!this.isBrowser) return;
      untracked(() => this.setupContinuous(mode, canvases));
    });

    // CONTINUOUS scale-invalidation: when zoom/fit/resize changes, drop painted
    // marks + in-flight tasks and repaint what's on screen; off-screen pages
    // repaint lazily as they scroll in.
    effect(() => {
      this.zoom();
      this.fit();
      this.mobile();
      this.viewportTick();
      if (!this.isBrowser || this.viewMode() !== 'continuous') return;
      untracked(() => this.invalidateContinuous());
    });
  }

  protected go(d: number): void {
    this.seededScroll = true; // OP206: the learner moved first, so no jump to the saved page later
    this.jumpPending = false; // OP253
    const target = Math.max(1, Math.min(this.pages(), this.page() + d));
    if (this.viewMode() === 'continuous') {
      // Paint it now, then scroll to it — the IO + scroll tracking then update
      // page()/maxPage() as the page arrives.
      this.paintPage(target);
      this.scrollToPage(target, 'smooth');
      return;
    }
    this.page.set(target);
    if (target > this.maxPage()) this.maxPage.set(target);
    this.emit();
    this.positionSave.emit({ last_page: target, max_page_reached: this.maxPage(), time_spent_delta_seconds: 3 });
  }

  /** Zoom the rendered page. Stepping exits fit-to-width. */
  protected zoomBy(dir: number): void {
    this.fit.set(false);
    this.zoom.update((z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z + dir * ZOOM_STEP)));
  }

  protected toggleFit(): void {
    this.fit.update((v) => !v);
  }

  protected toggleViewMode(): void {
    this.viewMode.update((m) => (m === 'continuous' ? 'paged' : 'continuous'));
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

  // ---- Continuous mode: observer + scroll tracking ---------------------------

  /** (Re)build the pre-render IntersectionObserver + scroll tracking for the
   *  current page list. Called from an effect (untracked) on mode/list changes. */
  private setupContinuous(mode: 'continuous' | 'paged', canvases: readonly ElementRef<HTMLCanvasElement>[]): void {
    // Rebuild from scratch: the @for recreates canvas elements, so old observer
    // registrations + "painted" marks no longer hold.
    this.io?.disconnect();
    this.io = null;
    this.wrapPage.clear();

    const scrollEl = this.scroll()?.nativeElement;
    if (mode !== 'continuous' || !scrollEl || canvases.length === 0) return;

    // Fresh (blank) canvases ⇒ nothing is painted yet.
    this.cancelAllRenders();
    this.rendered.clear();

    // Smooth current-page tracking on any document size. A single 200%-rootMargin
    // observer fires too few callbacks on short docs (a 3-page fixture can sit
    // wholly inside the pre-render band and never re-fire), so a rAF-throttled
    // scroll listener drives page()/maxPage(); it no-ops outside continuous mode.
    if (this.boundScrollEl !== scrollEl) {
      if (this.boundScrollEl) this.boundScrollEl.removeEventListener('scroll', this.onScroll);
      scrollEl.addEventListener('scroll', this.onScroll, { passive: true });
      this.boundScrollEl = scrollEl;
    }

    // Sample page-1 aspect to correct placeholder sizing, then seed scroll.
    void this.ensureAspect();

    // rootMargin 200% ⇒ a page starts painting ~2 viewports before it scrolls in.
    this.io = new IntersectionObserver(this.onIntersect, { root: scrollEl, rootMargin: '200% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
    for (const ref of canvases) {
      const el = ref.nativeElement;
      const wrap = el.parentElement;
      if (!wrap) continue;
      this.wrapPage.set(wrap, Number(el.dataset['page']));
      this.io.observe(wrap);
    }
  }

  private readonly onIntersect = (entries: IntersectionObserverEntry[]): void => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const n = this.wrapPage.get(e.target);
      if (n != null) this.paintPage(n); // lazy paint within the 200% pre-render band
    }
    this.updateActivePage();
  };

  private readonly onScroll = (): void => {
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.updateActivePage();
      // Guarantee the in-view band paints even if no IO threshold was crossed.
      const n = this.page();
      this.paintPage(n - 1); this.paintPage(n); this.paintPage(n + 1);
    });
  };

  /** Derive the current page (most-visible) + furthest page whose top has crossed
   *  the viewport midpoint, from live geometry. MUST NOT read progress() — it only
   *  writes page/maxPage so it never re-triggers the seed effect. */
  private updateActivePage(): void {
    if (this.viewMode() !== 'continuous') return;
    if (this.jumpPending) return; // OP253: keep the saved page on show until the jump is done
    const scrollEl = this.scroll()?.nativeElement;
    const canvases = this.pageCanvases();
    if (!scrollEl || canvases.length === 0) return;

    const cRect = scrollEl.getBoundingClientRect();
    const mid = cRect.top + cRect.height / 2;
    let bestPage = this.page();
    let bestVisible = 0;
    let furthest = 0;
    for (const ref of canvases) {
      const el = ref.nativeElement;
      const wrap = el.parentElement ?? el;
      const r = wrap.getBoundingClientRect();
      const visible = Math.min(r.bottom, cRect.bottom) - Math.max(r.top, cRect.top);
      const n = Number(el.dataset['page']);
      if (visible > bestVisible) { bestVisible = visible; bestPage = n; }
      if (r.top <= mid && n > furthest) furthest = n;
    }
    // Bottom-of-scroll safeguard: short docs (or a short final page) may never
    // push the last page's top above the midpoint, so completion (engagement 100)
    // could stall. Reaching the scroll bottom marks the last page as reached.
    if (scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 2) {
      furthest = Math.max(furthest, this.pages());
    }

    if (bestPage !== this.page()) this.page.set(bestPage);
    if (furthest > this.maxPage()) {
      this.maxPage.set(furthest);
      this.emit();
      // Throttled by construction: only fires when max_page_reached increases.
      this.positionSave.emit({ last_page: furthest, max_page_reached: this.maxPage(), time_spent_delta_seconds: 3 });
    }
  }

  /** Paint a continuous page on demand (skips already-painted / in-flight pages).
   *  Called from IO + scroll handlers (non-reactive), so its signal reads don't
   *  add effect dependencies. */
  private paintPage(n: number): void {
    if (this.viewMode() !== 'continuous' || n < 1 || n > this.pages()) return;
    if (this.rendered.has(n) || this.renderTasks.has(n)) return;
    const ref = this.pageCanvases().find((r) => Number(r.nativeElement.dataset['page']) === n);
    if (!ref) return;
    const useFit = this.fit() || this.mobile();
    void this.renderPage(ref.nativeElement, n, this.zoom(), useFit, this.src());
  }

  /** Zoom/fit/resize changed: drop painted marks + in-flight tasks and repaint the
   *  on-screen pages at the new scale (off-screen pages repaint lazily). */
  private invalidateContinuous(): void {
    this.cancelAllRenders();
    this.rendered.clear();
    const scrollEl = this.scroll()?.nativeElement;
    if (!scrollEl) return;
    const cRect = scrollEl.getBoundingClientRect();
    for (const ref of this.pageCanvases()) {
      const el = ref.nativeElement;
      const wrap = el.parentElement ?? el;
      const r = wrap.getBoundingClientRect();
      if (Math.min(r.bottom, cRect.bottom) - Math.max(r.top, cRect.top) > 0) {
        this.paintPage(Number(el.dataset['page']));
      }
    }
  }

  /** Sample page 1's aspect ratio once (uniform-page assumption) to correct
   *  placeholder heights, then seed the scroll position to the saved page. */
  private async ensureAspect(): Promise<void> {
    try {
      if (this.pageAspect() == null) {
        const doc = await this.ensureDoc(this.src());
        const vp = (await doc.getPage(1)).getViewport({ scale: 1 });
        this.pageAspect.set(vp.height / vp.width);
      }
    } catch {
      // Aspect is a nicety (placeholders fall back to FALLBACK_ASPECT); the
      // render path surfaces any real document-load error.
    }
    this.maybeSeedScroll();
  }

  /** One-shot: after continuous pages mount + placeholders are sized, jump to the
   *  page seeded from saved progress. Reads page() (seeded by the seed effect) —
   *  never progress(). */
  private maybeSeedScroll(): void {
    if (this.seededScroll || !this.isBrowser || this.viewMode() !== 'continuous') return;
    this.seededScroll = true;
    const target = this.seedTarget;
    if (target <= 1) { this.jumpPending = false; return; }
    // Double rAF so the placeholder min-heights from the aspect update are laid
    // out before we measure the scroll target.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.scrollToPage(target, 'auto');
      this.jumpPending = false; // OP253: from here the tracker follows the scroll again
      this.updateActivePage();
    }));
  }

  /** OP206: scrolls only the PDF's own box. scrollIntoView also scrolled the whole lesson page on
   *  desktop, so the title and the page toolbar went off screen on "Next page" and on reopening. */
  private scrollToPage(n: number, behavior: ScrollBehavior): void {
    const scrollEl = this.scroll()?.nativeElement;
    const wrap = this.pageCanvases().find((r) => Number(r.nativeElement.dataset['page']) === n)?.nativeElement.parentElement;
    if (!scrollEl || !wrap) return;
    const top = wrap.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop;
    scrollEl.scrollTo({ top, behavior });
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

  /** Load the PDFDocumentProxy once per link. Cookies only for the same-origin media
   *  API; the CDN is another site and its signed link needs none (SEC61). */
  private ensureDoc(url: string): Promise<PDFDocumentProxy> {
    if (this.docUrl === url && this.docPromise) return this.docPromise;
    const old = this.doc;
    this.doc = null;
    Promise.resolve(old?.destroy()).catch(() => undefined);
    this.docUrl = url;
    this.docPromise = this.loadPdfjs()
      .then((pdfjs) => pdfjs.getDocument({ url, withCredentials: url.startsWith('/') }).promise)
      .then((doc) => (this.doc = doc));
    return this.docPromise;
  }

  /** A load failed: renew the link once and repaint from the same page, else show the error. */
  private async onLoadFailed(failedUrl: string): Promise<void> {
    if (failedUrl === this.src()) {
      const fresh = await this.renewal.renew();
      if (failedUrl === this.src()) {
        if (!fresh?.storage_url || fresh.storage_url === failedUrl) {
          this.errored.set(true);
          this.loading.set(false);
          return;
        }
        this.src.set(fresh.storage_url); // paged mode repaints through its effect
      }
    }
    if (this.viewMode() === 'continuous') this.invalidateContinuous();
  }

  /** Render an arbitrary page into an arbitrary canvas. Per-page task lives in
   *  `renderTasks` (keyed by page) so cancellation is per-page; deletes are
   *  identity-guarded so a late cancel can't evict a newer task for the same
   *  page (matters when paged mode re-renders the same page number). */
  private async renderPage(canvas: HTMLCanvasElement, pageNum: number, zoom: number, useFit: boolean, url: string): Promise<void> {
    const prev = this.renderTasks.get(pageNum);
    if (prev) { try { prev.cancel(); } catch { /* already settled */ } }

    let task: RenderTask | null = null;
    try {
      const doc = await this.ensureDoc(url);
      const page = await doc.getPage(Math.max(1, Math.min(pageNum, doc.numPages)));

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas context unavailable');

      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      const base = page.getViewport({ scale: 1 });
      // Uniform-page assumption: sample the aspect ratio from the first painted page.
      if (this.pageAspect() == null) this.pageAspect.set(base.height / base.width);
      const cssWidth = Math.max(1, useFit ? this.containerWidth() : (PAGE_BASE_WIDTH * zoom) / 100);
      const scale = cssWidth / base.width;
      const viewport = page.getViewport({ scale: scale * dpr });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${viewport.height / dpr}px`;

      task = page.render({ canvasContext: ctx, viewport });
      this.renderTasks.set(pageNum, task);
      await task.promise;
      if (this.renderTasks.get(pageNum) === task) this.renderTasks.delete(pageNum);
      this.rendered.add(pageNum);
      this.errored.set(false);
      this.loading.set(false);
    } catch (err) {
      if (task && this.renderTasks.get(pageNum) === task) this.renderTasks.delete(pageNum);
      // A cancelled render (superseded by a newer page/zoom) is expected — ignore it.
      if (this.isCancel(err)) return;
      void this.onLoadFailed(url);
    }
  }

  /** Paged mode reuses a single shared canvas, so supersede any in-flight render
   *  before painting the requested page. Keeps the loading spinner + error
   *  fallback semantics of the original single-page render. */
  private async renderPaged(canvas: HTMLCanvasElement, pageNum: number, zoom: number, useFit: boolean, url: string): Promise<void> {
    this.cancelAllRenders();
    this.rendered.clear();
    this.errored.set(false);
    this.loading.set(true);
    await this.renderPage(canvas, pageNum, zoom, useFit, url);
  }

  private cancelAllRenders(): void {
    for (const t of this.renderTasks.values()) { try { t.cancel(); } catch { /* already settled */ } }
    this.renderTasks.clear();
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

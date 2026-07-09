// src/app/features/learn/lesson/viewers/text-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import type { PositionSaveBody } from '../../models/learner.models';

interface TextContent { content_html: string }

/**
 * Text/article viewer (L05). Renders sanitized HTML in a readable measure and
 * tracks reading engagement by scroll depth: it emits the live read-percent as the
 * reader scrolls (so the shell's engagement bar + "Read {pct}%" label move
 * continuously instead of snapping 0 → 100) and latches at 100 once the bottom is
 * reached — scroll-to-bottom is the completion threshold for text (design-tokens
 * §4.1). Restoring a previously-read lesson is owned by the shell: initialEngagement
 * seeds 100 from progress.scrolled_to_bottom, and onEngagement is monotonic, so a
 * live low reading here can never regress a restored 100.
 */
@Component({
  selector: 'app-text-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-immersive]': 'immersive()' },
  template: `
    <div class="card">
      <article #scroller class="prose" (scroll)="onScroll()">
        <div [innerHTML]="html()"></div>
        <div class="end-marker">— End of article —</div>
      </article>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      /* Mobile immersive: the reading card fills the whole stage edge-to-edge (no
         rounded corners / side borders) so the prose scroll area uses all the height
         instead of a 62vh cap that leaves a dead gap below. */
      :host(.is-immersive) { display: flex; height: 100%; }
      :host(.is-immersive) .card { flex: 1; display: flex; flex-direction: column; border: none; border-radius: 0; box-shadow: none; }
      :host(.is-immersive) .prose { max-height: none; flex: 1; }
      /* Prose sits in a distinct white reading card (mockup L05 .text-article-container).
         overflow:hidden clips the inner scroller to the rounded corners. */
      .card { background: #fff; border: 1px solid var(--border, #ece5d8); border-radius: 14px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04); overflow: hidden; }
      /* overflow-wrap:anywhere defends against un-wrappable content (long URLs, or
         author HTML that joins every word with &nbsp;) so it never overflows on narrow screens. */
      .prose { max-height: 62vh; overflow-y: auto; overflow-x: hidden; overflow-wrap: anywhere; padding: 4px 16px 24px; font-size: 1rem; line-height: 1.75; color: var(--text, #0f172a); }
      /* Constrain the reading measure (~680px) and centre it; on narrow screens the
         block collapses to the card width, so the overflow guards still hold. */
      .prose > div { max-width: 680px; margin: 0 auto; }
      .prose :is(img, video, table, pre) { max-width: 100%; }
      .prose :is(h1, h2, h3) { font-weight: 800; margin: 1.4em 0 0.5em; line-height: 1.3; }
      .prose h2 { font-size: 1.3rem; }
      .prose h3 { font-size: 1.1rem; }
      .prose p { margin: 0 0 1em; color: var(--text, #1E293B); }
      .prose ul, .prose ol { margin: 0 0 1em 1.3em; color: var(--text, #1E293B); }
      .prose li { margin: 0.3em 0; }
      .prose strong { color: var(--text, #0f172a); }
      .end-marker { text-align: center; font-size: 0.8rem; color: var(--text-soft, #94a3b8); padding: 20px 0 4px; }
    `,
  ],
})
export class TextViewerComponent {
  readonly content = input.required<TextContent>();
  /** Mobile immersive stage: fill the stage edge-to-edge (no capped reading card). */
  readonly immersive = input(false);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  // Scroll-progress tracking. `reachedEnd` latches at the bottom so engagement holds
  // at 100 (completion stays unlocked even if the reader scrolls back up) and the
  // scrolled_to_bottom position save fires exactly once. `rafId` coalesces scroll
  // bursts into one measurement per frame so we don't flood the parent with emits;
  // `lastPct` de-dupes identical percentages between frames.
  private reachedEnd = false;
  private lastPct = -1;
  private rafId = 0;

  protected readonly html = computed<SafeHtml>(() => {
    // Normalize non-breaking spaces (entity or raw U+00A0) to regular spaces so
    // prose wraps at word boundaries on narrow screens — some authored HTML joins
    // every word with &nbsp;, which would otherwise force horizontal overflow.
    const normalized = this.content().content_html.replace(/&nbsp;|\u00A0/g, ' ');
    // Sanitise admin-authored HTML with DOMPurify (M4LR-151) before trusting it:
    // strips <script>, on* handlers, javascript:/data: URLs etc. while keeping safe
    // rich prose. Only after DOMPurify has cleaned it do we bypass Angular's
    // (now-redundant) sanitizer so the cleaned markup renders intact.
    const clean = DOMPurify.sanitize(normalized, { USE_PROFILES: { html: true } });
    return this.sanitizer.bypassSecurityTrustHtml(clean);
  });

  constructor() {
    // Measure once after the first render so a short article that fits without
    // scrolling reports 100 immediately (nothing to scroll ⇒ already fully read).
    afterNextRender(() => this.measure());
    this.destroyRef.onDestroy(() => {
      if (this.rafId) cancelAnimationFrame(this.rafId);
    });
  }

  /** Scroll handler (bound in the template). Coalesces rapid scroll events into a
   *  single rAF-scheduled measurement so engagementChange isn't emitted per pixel. */
  protected onScroll(): void {
    if (this.rafId) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      this.measure();
    });
  }

  /** Emit live read-percent = clamp(0..100, scrollTop / (scrollHeight − clientHeight))
   *  as the reader scrolls. Reaching the bottom latches at 100 and fires the
   *  scrolled_to_bottom position save once so completion unlocks. */
  private measure(): void {
    const el = this.scroller().nativeElement;
    const scrollable = el.scrollHeight - el.clientHeight;
    const atBottom = scrollable <= 8 || el.scrollTop + el.clientHeight >= el.scrollHeight - 8;

    if (atBottom && !this.reachedEnd) {
      this.reachedEnd = true;
      this.positionSave.emit({ scrolled_to_bottom: true, time_spent_delta_seconds: 5 });
    }

    // Once the end has been reached, engagement latches at 100; otherwise report the
    // live scroll fraction. (`scrollable > 8` here ⇒ the division is never by ~0.)
    const pct = this.reachedEnd
      ? 100
      : Math.max(0, Math.min(100, Math.round((el.scrollTop / scrollable) * 100)));

    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.engagementChange.emit(pct);
    }
  }
}

// src/app/features/learn/lesson/viewers/text-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { computed } from '@angular/core';
import type { PositionSaveBody } from '../../models/learner.models';

interface TextContent { content_html: string }

/**
 * Text/article viewer (L05). Renders sanitized HTML in a readable measure; the
 * engagement metric is scroll-to-bottom → emits 100 once the reader reaches the
 * end (design-tokens §4.1).
 */
@Component({
  selector: 'app-text-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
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
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private reachedEnd = false;

  protected readonly html = computed<SafeHtml>(() => {
    // Normalize non-breaking spaces (entity or raw U+00A0) to regular spaces so
    // prose wraps at word boundaries on narrow screens — some authored HTML joins
    // every word with &nbsp;, which would otherwise force horizontal overflow.
    const normalized = this.content().content_html.replace(/&nbsp;|\u00A0/g, ' ');
    return this.sanitizer.bypassSecurityTrustHtml(normalized);
  });

  constructor() {
    afterNextRender(() => this.onScroll());
  }

  protected onScroll(): void {
    if (this.reachedEnd) return;
    const el = this.scroller().nativeElement;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
    if (atBottom) {
      this.reachedEnd = true;
      this.engagementChange.emit(100);
      this.positionSave.emit({ scrolled_to_bottom: true, time_spent_delta_seconds: 5 });
    }
  }
}

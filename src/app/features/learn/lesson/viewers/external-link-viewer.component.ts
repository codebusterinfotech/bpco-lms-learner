// src/app/features/learn/lesson/viewers/external-link-viewer.component.ts
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface ExternalLinkContent { url: string; link_title: string }

/**
 * External link viewer (L09). Two-step engagement: open the resource, then
 * confirm you've reviewed it (design-tokens §4.1 link_opened_and_confirmed).
 * Confirm is only enabled once the link has been opened.
 */
@Component({
  selector: 'app-external-link-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ext">
      <div class="ext-card">
        <span class="ext-ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19" /></svg>
        </span>
        <div class="ext-body">
          <span class="ext-eyebrow">External resource</span>
          <h3 class="ext-title">{{ content().link_title }}</h3>
          <span class="ext-url">{{ hostname() }}</span>
        </div>
      </div>

      @if (!opened()) {
        <a class="ext-open" [href]="content().url" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
          Open resource
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
        </a>
      } @else {
        <div class="ext-opened">
          <span class="ext-opened-tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          <span class="ext-opened-text">Opened at {{ openedTime() }} in a new tab</span>
          <a class="ext-reopen" [href]="content().url" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            Open again
          </a>
        </div>
      }

      @if (!confirmed()) {
        <div class="ext-confirm-card" [class.is-disabled]="!opened()">
          <h4 class="ext-confirm-q">Have you finished reviewing this resource?</h4>
          <p class="ext-confirm-help">Confirming lets us record your engagement with this lesson.</p>
          <button type="button" class="ext-confirm-btn" [disabled]="!opened()" (click)="onConfirm()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
            Yes, I have reviewed it
          </button>
          @if (!opened()) { <p class="ext-hint">Open the resource first to confirm.</p> }
        </div>
      } @else {
        <div class="ext-reviewed">
          <span class="ext-reviewed-tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          <span>Reviewed — you can mark this lesson complete.</span>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .ext { max-width: 560px; margin: 0 auto; padding: var(--space-6) var(--space-2); }
      .ext-card { display: flex; gap: 14px; align-items: center; padding: 18px; background: var(--card-bg, #fff); border: 1px solid var(--border, #ece5d8); border-radius: 14px; }
      .ext-ico { flex: 0 0 auto; width: 48px; height: 48px; border-radius: 12px; display: grid; place-items: center; background: #eef2ff; color: #4338ca; svg { width: 24px; height: 24px; } }
      .ext-eyebrow { font-size: 0.66rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-soft, #94a3b8); }
      .ext-title { font-size: 1.05rem; font-weight: 700; color: var(--text, #0f172a); margin-top: 2px; }
      .ext-url { font-size: 0.8rem; color: var(--text-muted, #64748b); }
      .ext-open { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: var(--space-4); padding: 13px; background: var(--brand, #ea580c); color: #fff; font-weight: 700; border-radius: 10px; box-shadow: var(--shadow-brand); svg { width: 18px; height: 18px; } }
      /* Confirm prompt (L09/M09): a dashed brand-tinted card with a question, help
         text and a filled orange "Yes, I have reviewed it" CTA — not a checkbox. */
      .ext-confirm-card { margin-top: var(--space-5); padding: 20px; text-align: center; background: var(--brand-bg, #fff1da); border: 1.5px dashed color-mix(in srgb, var(--brand, #ea580c) 45%, #fff); border-radius: 14px; &.is-disabled { opacity: 0.6; } }
      .ext-confirm-q { font-size: 0.95rem; font-weight: 700; color: var(--text, #0f172a); }
      .ext-confirm-help { margin-top: 4px; font-size: 0.8rem; color: var(--text-muted, #64748b); }
      .ext-confirm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; margin-top: 14px; padding: 12px 22px; background: var(--brand, #ea580c); color: #fff; font-weight: 700; font-size: 0.9rem; border: none; border-radius: 10px; cursor: pointer; box-shadow: var(--shadow-brand); svg { width: 17px; height: 17px; } &:disabled { background: color-mix(in srgb, var(--brand, #ea580c) 42%, #fff); cursor: not-allowed; box-shadow: none; } &:hover:not(:disabled) { background: var(--brand-dark, #c2410c); } }
      .ext-hint { margin-top: 10px; font-size: 0.78rem; color: var(--text-soft, #94a3b8); }
      .ext-reviewed { display: flex; align-items: center; gap: 10px; justify-content: center; margin-top: var(--space-5); padding: 14px 16px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; font-size: 0.9rem; font-weight: 600; color: #047857; }
      .ext-reviewed-tick { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 50%; background: #10b981; color: #fff; display: grid; place-items: center; svg { width: 13px; height: 13px; } }
      /* Green "opened in a new tab" strip (L09/M09), shown once the link is opened. */
      .ext-opened { display: flex; align-items: center; gap: 12px; margin-top: var(--space-4); padding: 10px 12px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9px; }
      .ext-opened-tick { flex: 0 0 auto; width: 22px; height: 22px; border-radius: 50%; background: #10b981; color: #fff; display: grid; place-items: center; svg { width: 12px; height: 12px; } }
      .ext-opened-text { flex: 1; font-size: 0.8125rem; font-weight: 600; color: #047857; }
      .ext-reopen { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; padding: 5px 9px; background: transparent; border: 1px solid #a7f3d0; color: #047857; font-size: 0.6875rem; font-weight: 700; border-radius: 6px; cursor: pointer; svg { width: 11px; height: 11px; } &:hover { background: rgba(255, 255, 255, 0.5); } }
    `,
  ],
})
export class ExternalLinkViewerComponent {
  readonly content = input.required<ExternalLinkContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  protected readonly opened = signal(false);
  protected readonly confirmed = signal(false);
  /** ISO timestamp of the (first/most-recent) open — seeded from progress, drives the strip. */
  protected readonly openedAt = signal<string | null>(null);

  /** e.g. "4:32 PM" from link_opened_at, for the green "Opened at …" strip. */
  protected readonly openedTime = computed(() => {
    const iso = this.openedAt();
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  });

  constructor() {
    // Restore opened()/confirmed() from saved progress (link_opened_at / link_confirmed
    // are in the payload). emit() reads opened()/confirmed(), so it MUST be untracked —
    // else onConfirm() writing confirmed() would re-trigger this effect and snap state back.
    effect(() => {
      const p = this.progress();
      if (p && 'link_opened_at' in p) {
        if (p.link_opened_at) {
          this.opened.set(true);
          this.openedAt.set(p.link_opened_at);
        }
        if (p.link_confirmed) this.confirmed.set(true);
        untracked(() => this.emitEngagement());
      }
    });
  }

  protected hostname(): string {
    try { return new URL(this.content().url).hostname; } catch { return this.content().url; }
  }
  protected onOpen(): void {
    const now = new Date().toISOString();
    this.opened.set(true);
    this.openedAt.set(now);
    this.emitEngagement(); // opened → 50%
    this.positionSave.emit({ link_opened_at: now, time_spent_delta_seconds: 1 });
  }
  protected onConfirm(): void {
    if (!this.opened()) return; // CTA is disabled until opened; guard anyway
    this.confirmed.set(true);
    this.emitEngagement(); // confirmed → 100%
    this.positionSave.emit({ link_confirmed: true, time_spent_delta_seconds: 1 });
  }

  /** Two-step engagement (design-tokens link_opened_and_confirmed): 0 → 50 (opened) → 100 (confirmed). */
  private emitEngagement(): void {
    this.engagementChange.emit(this.confirmed() ? 100 : this.opened() ? 50 : 0);
  }
}

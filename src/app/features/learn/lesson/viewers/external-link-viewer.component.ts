// src/app/features/learn/lesson/viewers/external-link-viewer.component.ts
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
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

      <a class="ext-open" [href]="content().url" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
        Open resource
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
      </a>

      <label class="ext-confirm" [class.is-disabled]="!opened()">
        <input type="checkbox" [checked]="confirmed()" [disabled]="!opened()" (change)="onConfirm($event)" />
        <span>I've opened and reviewed this resource</span>
      </label>
      @if (!opened()) { <p class="ext-hint">Open the resource first to confirm.</p> }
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
      .ext-confirm { display: flex; align-items: center; gap: 10px; margin-top: var(--space-5); padding: 14px 16px; border: 1px solid var(--border, #ece5d8); border-radius: 12px; cursor: pointer; font-size: 0.9rem; font-weight: 600; color: var(--text, #0f172a); input { width: 18px; height: 18px; accent-color: var(--brand, #ea580c); } &.is-disabled { opacity: 0.55; cursor: not-allowed; } }
      .ext-hint { margin-top: 8px; font-size: 0.78rem; color: var(--text-soft, #94a3b8); text-align: center; }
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

  protected hostname(): string {
    try { return new URL(this.content().url).hostname; } catch { return this.content().url; }
  }
  protected onOpen(): void {
    this.opened.set(true);
    this.positionSave.emit({ link_opened_at: new Date().toISOString(), time_spent_delta_seconds: 1 });
  }
  protected onConfirm(e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    this.confirmed.set(checked);
    this.engagementChange.emit(checked ? 100 : 0);
    if (checked) this.positionSave.emit({ link_confirmed: true, time_spent_delta_seconds: 1 });
  }
}

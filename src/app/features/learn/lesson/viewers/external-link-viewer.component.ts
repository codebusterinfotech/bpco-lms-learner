// src/app/features/learn/lesson/viewers/external-link-viewer.component.ts
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';
import * as dates from '../../../../shared/format/dates';

/** OP182: open_url is the signed address through our server that records the click (DEC-222 answer 3a). */
interface ExternalLinkContent { url: string; link_title: string; short_description?: string | null; open_url?: string }

/**
 * External link viewer (L09 desktop / M09 mobile). Desktop is a slate "resource
 * card" (banner + icon tile + domain strip). Mobile (immersive) is the compact
 * link-preview card — favicon header, title/description/URL — centred on a slate
 * backdrop. Opening the link records engagement AND (product request) auto-marks
 * the lesson reviewed → the shell auto-completes it (see autoComplete output),
 * so there is no separate confirm step.
 */
@Component({
  selector: 'app-external-link-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-immersive]': 'immersive()' },
  template: `
    @if (immersive()) {
      <!-- ============ MOBILE (M09): compact centred link-preview card ============ -->
      <div class="ext ext--mobile">
        <div class="link-card">
          <div class="link-card__head">
            <span class="link-card__favicon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
            </span>
            <span class="link-card__domain">{{ hostname() }}</span>
            <span class="link-card__ext" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </span>
          </div>

          <div class="link-card__body">
            @if (desc(); as d) {
              <div class="link-card__desc-wrap">
                <div #descEl class="link-card__desc" [class.is-clamped]="!descExpanded()">{{ d }}</div>
                @if (descOverflow() || descExpanded()) {
                  <button type="button" class="link-desc-toggle" (click)="descExpanded.set(!descExpanded())">{{ descExpanded() ? 'Show less' : 'Read more' }}</button>
                }
              </div>
            }
            <div class="link-card__url">{{ content().url }}</div>
            <!-- Original open button (with link_title) always shown; it also re-opens the link. -->
            <a class="link-card__open" [href]="openHref()" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
              {{ content().link_title }}
            </a>
            <!-- "Open link again" removed per request — the button above always shows and re-opens.
            <a class="link-card__reopen" [href]="openHref()" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
              Open link again
            </a>
            -->

          </div>

          @if (opened()) {
            <div class="link-card__opened">
              <span class="link-card__opened-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12" /></svg>
              </span>
              <span class="link-card__opened-text">Opened in browser</span>
              <span class="link-card__opened-time">{{ openedTime() }}</span>
            </div>
            <div class="link-card__reviewed">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
              {{ completed() ? 'Reviewed — lesson complete' : 'Reviewed' }}
            </div>
          }
        </div>
      </div>
    } @else {
      <!-- ============ DESKTOP (L09): slate banner resource card ============ -->
      <div class="ext">
        <div class="ext-card">
          <div class="ext-card__banner" aria-hidden="true">
            <span class="ext-card__domain">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
              {{ hostname() }}
            </span>
            <div class="ext-card__tile">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </div>
          </div>

          <div class="ext-card__body">
            @if (desc(); as d) {
              <p #descEl class="ext-card__desc" [class.is-clamped]="!descExpanded()">{{ d }}</p>
              @if (descOverflow() || descExpanded()) {
                <button type="button" class="ext-desc-toggle" (click)="descExpanded.set(!descExpanded())">{{ descExpanded() ? 'Show less' : 'Read more' }}</button>
              }
            }
            <p class="ext-card__url">{{ content().url }}</p>

            <!-- Original open button (with link_title) always shown; it also re-opens the link. -->
            <a class="ext-open" [href]="openHref()" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
              {{ content().link_title }}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>
            @if (!opened()) {
              <p class="ext-open-hint">Opens in a new tab and marks this lesson complete.</p>
            } @else {
              <div class="ext-opened">
                <span class="ext-opened__tick" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
                <span class="ext-opened__text">Opened at {{ openedTime() }} in a new tab</span>
                <!-- "Open again" removed per request — the button above always shows and re-opens.
                <a class="ext-reopen" [href]="openHref()" target="_blank" rel="noopener noreferrer" (click)="onOpen()">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
                  Open again
                </a>
                -->
              </div>
              <div class="ext-reviewed">
                <span class="ext-reviewed__tick" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
                <span>{{ completed() ? 'Reviewed — this lesson is marked complete.' : 'Reviewed — you can mark this lesson complete.' }}</span>
              </div>
            }
          </div>
        </div>

        <span class="ext-attr">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
          External resource · {{ hostname() }}
        </span>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }
      /* Immersive/mobile: the shell paints the slate backdrop (.lm-stage--link); the
         viewer fills it and vertically centres the compact card. */
      :host(.is-immersive) { display: flex; height: 100%; }
      .ext--mobile { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 20px; }

      /* ---- Desktop (L09) banner card ---- */
      .ext { width: 100%; }
      .ext-card { background: var(--card-bg, #fff); border: 1.5px solid var(--border, #e2e8f0); border-radius: 14px; overflow: hidden; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06); }
      .ext-card__banner { position: relative; height: 190px; display: grid; place-items: center; background: linear-gradient(135deg, #334155 0%, #475569 60%, #64748b 100%); overflow: hidden; }
      .ext-card__banner::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 20% 20%, rgba(255, 255, 255, 0.14), transparent 55%), radial-gradient(circle at 85% 90%, rgba(255, 255, 255, 0.06), transparent 45%); pointer-events: none; }
      .ext-card__domain { position: absolute; top: 14px; left: 14px; z-index: 2; display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; background: rgba(0, 0, 0, 0.4); backdrop-filter: blur(6px); color: #fff; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.02em; border-radius: 6px; svg { width: 12px; height: 12px; } }
      .ext-card__tile { position: relative; z-index: 1; width: 84px; height: 84px; border-radius: 16px; display: grid; place-items: center; background: rgba(255, 255, 255, 0.14); border: 1px solid rgba(255, 255, 255, 0.22); box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2); svg { width: 36px; height: 36px; color: rgba(255, 255, 255, 0.95); } }

      .ext-card__body { padding: 20px 24px 22px; }
      .ext-card__desc { font-size: 0.9rem; color: var(--text-muted, #475569); line-height: 1.55; margin-bottom: 4px; }
      /* Short description: 5 lines by default, then Read more / Show less. */
      .is-clamped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; line-clamp: 5; overflow: hidden; }
      .ext-desc-toggle { margin: 0 0 10px; padding: 2px 0; background: none; border: none; color: var(--brand, #ea580c); font-size: 0.82rem; font-weight: 700; cursor: pointer; &:hover { text-decoration: underline; } }
      .ext-card__url { font-size: 0.78rem; color: var(--text-muted, #64748b); font-family: 'Menlo', 'Consolas', monospace; word-break: break-all; }

      .ext-open { display: inline-flex; align-items: center; justify-content: center; gap: 8px; margin-top: 18px; padding: 12px 22px; background: var(--brand, #ea580c); color: #fff; font-weight: 700; font-size: 0.9rem; border-radius: 10px; box-shadow: var(--shadow-brand); svg { width: 17px; height: 17px; } &:hover { background: var(--brand-dark, #c2410c); } }
      .ext-open-hint { margin-top: 10px; font-size: 0.78rem; color: var(--text-soft, #94a3b8); }
      .ext-opened { display: flex; align-items: center; gap: 12px; margin-top: 18px; padding: 10px 12px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9px; }
      .ext-opened__tick { flex: 0 0 auto; width: 22px; height: 22px; border-radius: 50%; background: #10b981; color: #fff; display: grid; place-items: center; svg { width: 12px; height: 12px; } }
      .ext-opened__text { flex: 1; font-size: 0.8125rem; font-weight: 600; color: #047857; }
      .ext-reopen { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; padding: 5px 9px; background: transparent; border: 1px solid #a7f3d0; color: #047857; font-size: 0.69rem; font-weight: 700; border-radius: 6px; cursor: pointer; svg { width: 11px; height: 11px; } &:hover { background: rgba(255, 255, 255, 0.5); } }
      .ext-reviewed { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding: 12px 14px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; font-size: 0.88rem; font-weight: 600; color: #047857; }
      .ext-reviewed__tick { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 50%; background: #10b981; color: #fff; display: grid; place-items: center; svg { width: 13px; height: 13px; } }
      .ext-attr { display: inline-flex; align-items: center; gap: 7px; margin-top: 14px; padding: 5px 9px; background: #f1f5f9; border: 1px solid #cbd5e1; color: #334155; border-radius: 6px; font-size: 0.69rem; font-weight: 600; svg { width: 11px; height: 11px; } }

      /* ---- Mobile (M09) compact link-preview card ---- */
      .link-card { width: 100%; max-width: 320px; background: #fff; border-radius: 16px; box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16), 0 4px 10px rgba(15, 23, 42, 0.06); overflow: hidden; }
      .link-card__head { display: flex; align-items: center; gap: 9px; padding: 11px 14px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
      .link-card__favicon { flex: 0 0 auto; width: 24px; height: 24px; border-radius: 6px; background: #334155; color: #fff; display: grid; place-items: center; svg { width: 12px; height: 12px; } }
      .link-card__domain { flex: 1; min-width: 0; font-size: 0.75rem; font-weight: 700; color: #334155; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .link-card__ext { flex: 0 0 auto; color: #94a3b8; display: inline-flex; svg { width: 12px; height: 12px; } }

      .link-card__body { padding: 16px 15px 15px; }
      .link-card__desc-wrap { margin-bottom: 12px; }
      .link-card__desc { font-size: 0.75rem; color: #475569; line-height: 1.5; }
      .link-desc-toggle { margin-top: 3px; padding: 1px 0; background: none; border: none; color: var(--brand, #ea580c); font-size: 0.72rem; font-weight: 700; cursor: pointer; &:hover { text-decoration: underline; } }
      .link-card__url { font-size: 0.69rem; color: #64748b; font-family: 'Menlo', 'Consolas', monospace; margin-bottom: 14px; word-break: break-all; }
      .link-card__open { display: flex; width: 100%; align-items: center; justify-content: center; gap: 7px; padding: 11px 12px; background: var(--brand, #ea580c); color: #fff; border-radius: 9px; font-size: 0.8125rem; font-weight: 700; box-shadow: 0 4px 12px color-mix(in srgb, var(--brand, #ea580c) 30%, transparent); svg { width: 14px; height: 14px; } &:hover { background: var(--brand-dark, #c2410c); } }
      .link-card__reopen { display: inline-flex; align-items: center; gap: 5px; padding: 8px 12px; background: #f1f5f9; border: 1px solid #cbd5e1; color: #334155; border-radius: 8px; font-size: 0.69rem; font-weight: 700; svg { width: 12px; height: 12px; } &:hover { background: #e2e8f0; } }

      .link-card__opened { display: flex; align-items: center; gap: 9px; padding: 9px 14px; background: #ecfdf5; border-top: 1px solid #a7f3d0; }
      .link-card__opened-icon { flex: 0 0 auto; width: 20px; height: 20px; border-radius: 50%; background: #10b981; color: #fff; display: grid; place-items: center; svg { width: 11px; height: 11px; } }
      .link-card__opened-text { flex: 1; font-size: 0.69rem; font-weight: 700; color: #047857; }
      .link-card__opened-time { flex: 0 0 auto; font-size: 0.625rem; color: #047857; font-weight: 600; opacity: 0.7; font-variant-numeric: tabular-nums; }
      .link-card__reviewed { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #ecfdf5; border-top: 1px solid #a7f3d0; font-size: 0.72rem; font-weight: 700; color: #047857; svg { flex: 0 0 auto; width: 14px; height: 14px; color: #10b981; } }
    `,
  ],
})
export class ExternalLinkViewerComponent {
  readonly content = input.required<ExternalLinkContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly completed = input(false);
  readonly immersive = input(false);
  /** Lesson description (mobile card blurb; omitted on desktop where the Overview shows it). */
  readonly description = input('');
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();
  /** Emitted when the learner opens the link — asks the shell to auto-mark the
   *  lesson complete (product request: click the link → lesson done). */
  readonly autoComplete = output<void>();

  protected readonly opened = signal(false);
  protected readonly confirmed = signal(false);
  /** ISO timestamp of the (first/most-recent) open — seeded from progress, drives the strip. */
  protected readonly openedAt = signal<string | null>(null);

  /** e.g. "4:32 PM" from link_opened_at, for the green "Opened at …" strip. */
  protected readonly openedTime = computed(() => {
    const iso = this.openedAt();
    if (!iso) return '';
    return dates.formatTime(iso); // LF44
  });

  /** Blurb shown on screen: the link's own short_description wins; falls back to
   *  the lesson description passed by the shell. */
  protected readonly desc = computed(() => this.content().short_description || this.description());
  /** "Read more" state + whether the (5-line-clamped) description overflows. */
  protected readonly descExpanded = signal(false);
  protected readonly descOverflow = signal(false);
  private readonly descEl = viewChild<ElementRef<HTMLElement>>('descEl');

  constructor() {
    // Collapse the description again when the lesson (content) changes.
    effect(() => { this.desc(); untracked(() => this.descExpanded.set(false)); });
    // After render, measure the clamped description; overflow ⇒ show Read more/Show less.
    afterRenderEffect(() => {
      const el = this.descEl()?.nativeElement;
      this.desc(); // re-measure when the text changes
      if (!el) { this.descOverflow.set(false); return; }
      if (!this.descExpanded()) this.descOverflow.set(el.scrollHeight - el.clientHeight > 1);
    });
    // Restore opened()/confirmed() from saved progress (link_opened_at / link_confirmed
    // are in the payload). emit() reads opened()/confirmed(), so it MUST be untracked —
    // else a later state write would re-trigger this effect and snap state back.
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

  /** OP182: the button goes through our server (it records the click, then sends the browser on). */
  protected readonly openHref = computed(() => this.content().open_url || this.content().url);

  protected hostname(): string {
    try { return new URL(this.content().url).hostname; } catch { return this.content().url; }
  }

  /** Opening the link is the single engagement step: the screen shows it opened (100%) and asks the
   *  shell to complete the lesson. OP182: the click itself is recorded by our server on the way to
   *  the site (openHref); the app no longer sends "opened" or "confirmed". */
  protected onOpen(): void {
    this.opened.set(true);
    this.openedAt.set(new Date().toISOString());
    this.confirmed.set(true);
    this.emitEngagement(); // opened + confirmed → 100
    // The shell waits for the server to have the click (it retries quietly) and ignores a lesson
    // that is already complete.
    if (!this.completed()) this.autoComplete.emit();
  }

  /** Engagement (design-tokens link_opened_and_confirmed): 0 → 50 (legacy opened-only) → 100 (reviewed). */
  private emitEngagement(): void {
    this.engagementChange.emit(this.confirmed() ? 100 : this.opened() ? 50 : 0);
  }
}

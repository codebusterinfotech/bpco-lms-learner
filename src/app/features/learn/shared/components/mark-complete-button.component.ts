// src/app/features/learn/shared/components/mark-complete-button.component.ts
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { MarkCompleteState } from '../../tokens/engagement';

/**
 * The single Mark Complete button with 3 states + progress ring (impl-notes §7,
 * design-tokens §4.2). LOCKED shows a snapping emerald ring at engagement%;
 * READY is vibrant orange (full ring + check); DONE is an emerald pill labelled
 * "Completed". Ring: cx=22 cy=22 r=20, circumference 2πr = 125.66.
 */
@Component({
  selector: 'app-mark-complete-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="mc"
      [class.mc--locked]="state() === 'locked'"
      [class.mc--ready]="state() === 'ready'"
      [class.mc--done]="state() === 'done'"
      [class.mc--next]="state() === 'done' && hasNext()"
      [disabled]="state() === 'locked'"
      [attr.aria-label]="ariaLabel()"
      (click)="onClick()"
    >
      <svg class="ring" viewBox="0 0 44 44" aria-hidden="true">
        @if (state() === 'locked') {
          <circle class="ring-bg" cx="22" cy="22" r="20" />
          <circle class="ring-fg" cx="22" cy="22" r="20" [style.stroke-dashoffset]="dashoffset()" />
        } @else {
          <circle class="ring-full" cx="22" cy="22" r="20" />
          <polyline class="ring-check" points="14 22.5 19.5 28 30 16.5" />
        }
      </svg>
      <span class="label">{{ label() }}</span>
    </button>
  `,
  styles: [
    `
      .mc {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        height: 48px;
        padding: 0 16px;
        border: 1px solid transparent;
        border-radius: var(--radius-md, 8px);
        font-size: 14px;
        font-weight: 700;
        transition:
          background var(--motion-med, 240ms ease-out),
          color var(--motion-med, 240ms ease-out),
          box-shadow var(--motion-med, 240ms ease-out);
      }
      @media (prefers-reduced-motion: reduce) {
        .mc { transition: none; }
      }
      .mc--locked {
        background: var(--mark-locked-bg, #f1f5f9);
        color: var(--mark-locked-fg, #94a3b8);
        border-color: var(--mark-locked-border, #e2e8f0);
        cursor: not-allowed;
      }
      .mc--ready {
        background: var(--mark-ready-bg, #ea580c);
        color: var(--mark-ready-fg, #fff);
        box-shadow: var(--mark-ready-shadow, 0 4px 14px rgba(234, 88, 12, 0.28));
      }
      .mc--done {
        background: var(--mark-done-bg, #d1fae5);
        color: var(--mark-done-fg, #047857);
        border-color: var(--mark-done-border, #6ee7b7);
        cursor: default;
      }
      /* Mid-course completion: the DONE pill becomes a live "Next lesson →" CTA. */
      .mc--next {
        cursor: pointer;
      }
      .ring {
        width: 22px;
        height: 22px;
        flex: 0 0 auto;
        transform: rotate(-90deg);
      }
      .ring-bg,
      .ring-fg,
      .ring-full {
        fill: none;
        stroke-width: var(--ring-width, 3);
      }
      .ring-bg { stroke: var(--ring-stroke-bg-locked, #e2e8f0); }
      .ring-fg {
        stroke: var(--ring-stroke-locked, #10b981);
        stroke-linecap: round;
        stroke-dasharray: 125.66;
      }
      .ring-full { stroke: currentColor; }
      .ring-check {
        fill: none;
        stroke: currentColor;
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
        transform: rotate(90deg);
        transform-origin: 22px 22px;
      }
    `,
  ],
})
export class MarkCompleteButtonComponent {
  readonly state = input.required<MarkCompleteState>();
  readonly engagementPercent = input.required<number>();
  /** When the lesson is DONE and a next lesson exists, the button relabels to
   *  "Next lesson →" and becomes a live nav CTA (flows.md §1). Defaults to the
   *  original non-interactive "Completed" pill when there is no next lesson. */
  readonly hasNext = input(false);
  readonly clicked = output<void>();

  private readonly CIRCUMFERENCE = 125.66; // 2π·20

  protected readonly dashoffset = computed(
    () => this.CIRCUMFERENCE * (1 - Math.min(this.engagementPercent(), 100) / 100),
  );

  protected readonly label = computed(() => {
    if (this.state() !== 'done') return 'Mark complete';
    return this.hasNext() ? 'Next lesson →' : 'Completed';
  });

  protected readonly ariaLabel = computed(() => {
    const s = this.state();
    if (s === 'done') return this.hasNext() ? 'Go to next lesson' : 'Lesson completed';
    if (s === 'ready') return 'Mark lesson complete';
    return `${Math.round(this.engagementPercent())} percent complete, keep going to mark complete`;
  });

  protected onClick(): void {
    if (this.state() === 'ready' || (this.state() === 'done' && this.hasNext())) this.clicked.emit();
  }
}

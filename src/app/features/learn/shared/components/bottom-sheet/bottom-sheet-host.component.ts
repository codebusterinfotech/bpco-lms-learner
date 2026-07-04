// src/app/features/learn/shared/components/bottom-sheet/bottom-sheet-host.component.ts
import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { BottomSheetService, TIER_VH } from './bottom-sheet.service';

/**
 * Single global host for {@link BottomSheetService} (mounted once in app.html,
 * so it works on the immersive lesson/quiz routes that live outside the app
 * shell). Backdrop tap / Esc / swipe-down on the handle dismisses. Springs up
 * from the bottom (design-tokens §10, §13 --motion-sheet).
 */
@Component({
  selector: 'app-bottom-sheet-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet],
  template: `
    @if (active(); as a) {
      <div class="bs-backdrop" (click)="dismiss()">
        <div
          class="bs-panel"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="a.ariaLabel"
          [style.max-height.vh]="vh()"
          [style.transform]="dragY() ? 'translateY(' + dragY() + 'px)' : null"
          [class.bs-panel--dragging]="dragY() > 0"
          (click)="$event.stopPropagation()"
        >
          <div
            class="bs-handle"
            (touchstart)="onDragStart($event)"
            (touchmove)="onDragMove($event)"
            (touchend)="onDragEnd()"
          >
            <span class="bs-handle-bar"></span>
          </div>
          <div class="bs-body">
            <ng-container *ngComponentOutlet="a.component; injector: a.injector" />
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .bs-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        background: var(--sheet-backdrop-bg, rgba(11, 18, 32, 0.55));
        backdrop-filter: blur(var(--sheet-backdrop-blur, 2px));
        animation: bs-fade var(--motion-modal-backdrop, 180ms ease-out);
      }
      .bs-panel {
        position: relative;
        width: 100%;
        max-width: 460px;
        display: flex;
        flex-direction: column;
        background: var(--sheet-bg, #fff);
        border-radius: var(--sheet-radius, 20px 20px 0 0);
        box-shadow: var(--sheet-shadow, 0 -12px 40px rgba(0, 0, 0, 0.24));
        animation: bs-rise var(--motion-sheet, 320ms cubic-bezier(0.16, 1, 0.3, 1));
        overflow: hidden;
      }
      .bs-panel--dragging {
        animation: none;
        transition: none;
      }
      .bs-handle {
        display: flex;
        justify-content: center;
        padding: var(--sheet-handle-bar-padding, 8px 0 3px);
        flex: 0 0 auto;
        cursor: grab;
        touch-action: none;
      }
      .bs-handle-bar {
        width: var(--sheet-handle-bar-width, 40px);
        height: var(--sheet-handle-bar-height, 4px);
        border-radius: 999px;
        background: var(--sheet-handle-bar-bg, #cbd5e1);
      }
      .bs-body {
        flex: 1 1 auto;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }
      @keyframes bs-fade {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes bs-rise {
        from { transform: translateY(100%); }
        to { transform: translateY(0); }
      }
      @media (prefers-reduced-motion: reduce) {
        .bs-panel { animation-duration: 160ms; }
      }
    `,
  ],
})
export class BottomSheetHostComponent {
  private readonly sheets = inject(BottomSheetService);
  protected readonly active = this.sheets.active;
  protected readonly vh = computed(() => TIER_VH[this.active()?.tier ?? 'medium']);

  protected readonly dragY = signal(0);
  private dragStartY = 0;

  protected dismiss(): void {
    this.sheets.dismiss();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.active()) this.dismiss();
  }

  protected onDragStart(e: TouchEvent): void {
    this.dragStartY = e.touches[0]?.clientY ?? 0;
  }
  protected onDragMove(e: TouchEvent): void {
    const y = e.touches[0]?.clientY ?? 0;
    const delta = y - this.dragStartY;
    if (delta > 0) this.dragY.set(delta);
  }
  protected onDragEnd(): void {
    if (this.dragY() > 60) this.dismiss();
    this.dragY.set(0);
  }
}

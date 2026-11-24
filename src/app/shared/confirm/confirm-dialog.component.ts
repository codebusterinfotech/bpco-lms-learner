// src/app/shared/confirm/confirm-dialog.component.ts
import { ChangeDetectionStrategy, Component, HostListener, computed, inject } from '@angular/core';
import { ConfirmService } from './confirm.service';

/**
 * Single global host for {@link ConfirmService} (mounted once in app.html).
 * Renders a centered ~460px modal on a dim backdrop, warm design-token styled.
 * Esc / backdrop click = cancel; Enter is not bound so a destructive default
 * isn't triggered accidentally.
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (req(); as r) {
      <div class="cd-backdrop" role="presentation" (click)="cancel()">
        <!-- OP95: the click only stops at the box so it does not reach the backdrop; it is not an action. -->
        <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events -->
        <div
          class="cd-modal"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cd-title"
          aria-describedby="cd-msg"
          (click)="$event.stopPropagation()"
        >
          <h2 class="cd-title" id="cd-title">{{ r.title }}</h2>
          <p class="cd-msg" id="cd-msg">{{ r.message }}</p>
          <div class="cd-actions">
            <button type="button" class="cd-btn cd-btn--ghost" (click)="cancel()">
              {{ r.cancelLabel || 'Cancel' }}
            </button>
            <button
              type="button"
              class="cd-btn"
              [class.cd-btn--danger]="r.severity !== 'primary'"
              [class.cd-btn--primary]="r.severity === 'primary'"
              (click)="confirm()"
            >
              {{ r.confirmLabel || 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .cd-backdrop {
        position: fixed;
        inset: 0;
        z-index: var(--z-modal);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-4);
        background: rgba(28, 25, 23, 0.45);
        animation: cd-fade 120ms ease-out;
      }
      .cd-modal {
        width: 100%;
        max-width: 460px;
        background: var(--color-surface);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-xl);
        padding: var(--space-6);
        animation: cd-pop 140ms ease-out;
      }
      .cd-title {
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
        color: var(--color-text);
      }
      .cd-msg {
        margin: var(--space-2) 0 0;
        font-size: var(--text-base);
        color: var(--color-text-muted);
        line-height: 1.5;
      }
      .cd-actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-3);
        margin-top: var(--space-6);
      }
      .cd-btn {
        min-height: 40px;
        padding: 0 var(--space-5);
        border: 1px solid transparent;
        border-radius: var(--radius-md);
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
        cursor: pointer;
        transition:
          background var(--transition-base),
          border-color var(--transition-base),
          color var(--transition-base);
      }
      .cd-btn--ghost {
        background: var(--color-surface);
        border-color: var(--color-border-strong);
        color: var(--color-text);
      }
      .cd-btn--ghost:hover {
        background: var(--color-surface-alt);
      }
      .cd-btn--danger {
        background: var(--color-danger);
        color: #fff;
      }
      .cd-btn--danger:hover {
        background: #b91c1c;
      }
      .cd-btn--primary {
        background: var(--color-tenant-brand);
        color: #fff;
      }
      .cd-btn--primary:hover {
        background: var(--color-tenant-brand-hover);
      }
      @keyframes cd-fade {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }
      @keyframes cd-pop {
        from {
          opacity: 0;
          transform: translateY(8px) scale(0.98);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  private readonly confirmService = inject(ConfirmService);
  protected readonly req = this.confirmService.request;
  protected readonly isOpen = computed(() => this.req() !== null);

  protected confirm(): void {
    this.confirmService.respond(true);
  }

  protected cancel(): void {
    this.confirmService.respond(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.isOpen()) this.cancel();
  }
}

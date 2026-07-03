// src/app/shared/confirm/confirm.service.ts
import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 'danger' → red confirm button (destructive, e.g. discard changes). */
  severity?: 'danger' | 'primary';
}

interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

/**
 * Promise-based confirm dialog. `confirm()` opens the single global
 * <app-confirm-dialog> host (in app.html) and resolves true/false when the user
 * chooses. Backs the CanDeactivate dirty-form guard (impl-notes §9).
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly _request = signal<ConfirmRequest | null>(null);
  readonly request = this._request.asReadonly();

  confirm(options: ConfirmOptions): Promise<boolean> {
    // If a dialog is already open, reject the previous one before replacing it.
    this._request()?.resolve(false);
    return new Promise<boolean>((resolve) => this._request.set({ ...options, resolve }));
  }

  respond(confirmed: boolean): void {
    const req = this._request();
    if (!req) return;
    this._request.set(null);
    req.resolve(confirmed);
  }
}

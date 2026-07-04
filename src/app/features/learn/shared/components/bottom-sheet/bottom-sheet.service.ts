// src/app/features/learn/shared/components/bottom-sheet/bottom-sheet.service.ts
// -----------------------------------------------------------------------------
// Lightweight bottom-sheet primitive (design-tokens §10, impl-notes §16). No
// @angular/cdk in this repo, so this mirrors the existing ConfirmService pattern:
// a root service holds a signal that the single global <app-bottom-sheet-host>
// (in app.html) renders. Content components are rendered via NgComponentOutlet
// with a scoped injector exposing BOTTOM_SHEET_DATA + a BottomSheetRef.
// -----------------------------------------------------------------------------
import { Injectable, InjectionToken, Injector, Type, inject, signal } from '@angular/core';

/** Height tiers → max-height vh (design-tokens §10). */
export type BottomSheetTier = 'small' | 'compact' | 'medium' | 'large' | 'full';
export const TIER_VH: Readonly<Record<BottomSheetTier, number>> = Object.freeze({
  small: 60, // submit confirm (M11f)
  compact: 62, // retake confirm (M15)
  medium: 78, // Q navigator (M11d)
  large: 85, // info modal (M03i)
  full: 88, // curriculum drawer (M03c)
});

/** Injected into a sheet's content component to read its data payload. */
export const BOTTOM_SHEET_DATA = new InjectionToken<unknown>('BOTTOM_SHEET_DATA');

/** Handle returned from open(); the content component injects it to close itself. */
export class BottomSheetRef<R = unknown> {
  private _resolve!: (value: R | undefined) => void;
  readonly closed = new Promise<R | undefined>((res) => (this._resolve = res));
  /** Set by the service so close() can also tear down the host. */
  _onClose: (() => void) | null = null;

  close(result?: R): void {
    this._onClose?.();
    this._resolve(result);
  }
}

export interface OpenSheetConfig<D> {
  data?: D;
  tier?: BottomSheetTier;
  ariaLabel?: string;
}

interface ActiveSheet {
  component: Type<unknown>;
  injector: Injector;
  tier: BottomSheetTier;
  ariaLabel: string;
  ref: BottomSheetRef<unknown>;
}

@Injectable({ providedIn: 'root' })
export class BottomSheetService {
  private readonly parent = inject(Injector);
  private readonly _active = signal<ActiveSheet | null>(null);
  readonly active = this._active.asReadonly();

  open<R = unknown, D = unknown>(
    component: Type<unknown>,
    config: OpenSheetConfig<D> = {},
  ): BottomSheetRef<R> {
    // Only one sheet at a time — dismiss any current one first.
    this._active()?.ref.close();

    const ref = new BottomSheetRef<R>();
    ref._onClose = () => {
      if (this._active()?.ref === (ref as BottomSheetRef<unknown>)) this._active.set(null);
    };
    const injector = Injector.create({
      parent: this.parent,
      providers: [
        { provide: BOTTOM_SHEET_DATA, useValue: config.data ?? null },
        { provide: BottomSheetRef, useValue: ref },
      ],
    });
    this._active.set({
      component,
      injector,
      tier: config.tier ?? 'medium',
      ariaLabel: config.ariaLabel ?? 'Dialog',
      ref: ref as BottomSheetRef<unknown>,
    });
    return ref;
  }

  /** Dismiss the current sheet (backdrop / Esc / swipe-down) with no result. */
  dismiss(): void {
    this._active()?.ref.close();
  }
}

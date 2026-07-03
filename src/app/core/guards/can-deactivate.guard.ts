// src/app/core/guards/can-deactivate.guard.ts
import { CanDeactivateFn } from '@angular/router';

/** A route component that wants a say in whether the user may navigate away. */
export interface CanComponentDeactivate {
  canDeactivate(): boolean | Promise<boolean>;
}

/**
 * Generic dirty-form guard (impl-notes §9). Delegates to the component's own
 * canDeactivate(), which pops the "Discard changes?" confirm when the form is
 * dirty. Components without the hook are always allowed to leave.
 */
export const canDeactivateGuard: CanDeactivateFn<CanComponentDeactivate> = (component) =>
  component?.canDeactivate ? component.canDeactivate() : true;

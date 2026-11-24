// src/app/shared/a11y/key-activate.directive.ts
import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/**
 * OP95: lets a keyboard user press Enter or Space on a clickable element that is not a real
 * button (a div, span, img…) and get exactly the same action as a click.
 *
 * Use it together with role="button" and tabindex="0" in the template (the lint rules read
 * those attributes; this directive only adds the keys). It never changes how anything looks.
 *
 * - Keys pressed on an inner button, link or field are ignored, so a card with its own buttons
 *   inside never runs both actions.
 * - A mouse or finger click must behave exactly as before tabindex was added: before, such an
 *   element never took focus. tabindex="0" makes the browser focus it on click, so focus that a
 *   pointer click gave is removed again right after the click. Keyboard focus is never touched.
 */
/** What a mouse press can focus: the browser's own list of focusable elements. */
const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

@Directive({ selector: '[appKeyActivate]' })
export class KeyActivateDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private focusedBeforePointer = false;

  @HostListener('keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target !== this.host.nativeElement) return;
    if (event.repeat) return;
    // Space would scroll the page; Enter on some hosts could submit a form around it.
    event.preventDefault();
    this.host.nativeElement.click();
  }

  @HostListener('pointerdown')
  protected onPointerDown(): void {
    this.focusedBeforePointer = document.activeElement === this.host.nativeElement;
  }

  @HostListener('click', ['$event'])
  protected onClick(event: MouseEvent): void {
    // detail > 0 = a real mouse or touch click; the click() from a key above has detail 0.
    const host = this.host.nativeElement;
    if (event.detail > 0 && !this.focusedBeforePointer && document.activeElement === host) {
      // Without tabindex the browser would have focused the nearest focusable parent, or nothing.
      const parent = nativeFocusParent(host);
      if (parent) parent.focus({ preventScroll: true });
      else host.blur();
    }
  }
}

/**
 * The parent a mouse press would have focused before OP95: parents that are focusable only because
 * they also carry this directive (their tabindex came with OP95) are skipped.
 */
function nativeFocusParent(host: HTMLElement): HTMLElement | null {
  for (let el = host.parentElement; el; el = el.parentElement) {
    if (el.hasAttribute('appkeyactivate')) continue;
    if (el.matches(FOCUSABLE)) return el;
  }
  return null;
}

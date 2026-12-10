// OP246 (user 2026-12-10, a): the locked Mark complete shows a lock icon, not a part-filled ring
// (on the phone the ring looked like a loading spinner). Ready and done are unchanged.
import { TestBed } from '@angular/core/testing';
import { MarkCompleteButtonComponent } from './mark-complete-button.component';
import type { MarkCompleteState } from '../../tokens/engagement';

function render(state: MarkCompleteState, pct = 55) {
  const f = TestBed.createComponent(MarkCompleteButtonComponent);
  f.componentRef.setInput('state', state);
  f.componentRef.setInput('engagementPercent', pct);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('MarkCompleteButtonComponent (OP246)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('locked: a lock icon, no progress ring; the screen-reader text still gives the percent', () => {
    const el = render('locked', 55);
    expect(el.querySelector('[data-testid="mc-lock"]')).not.toBeNull();
    expect(el.querySelector('.ring-fg')).toBeNull();
    expect(el.querySelector('.ring-bg')).toBeNull();
    expect(el.querySelector('button')!.getAttribute('aria-label')).toBe('55 percent complete, keep going to mark complete');
    expect(el.querySelector('.label')!.textContent!.trim()).toBe('Mark complete');
    expect(el.querySelector('button')!.disabled).toBe(true);
  });

  it('ready and done keep the full ring with the check', () => {
    for (const s of ['ready', 'done'] as const) {
      const el = render(s);
      expect(el.querySelector('[data-testid="mc-lock"]')).toBeNull();
      expect(el.querySelector('.ring-full')).not.toBeNull();
      expect(el.querySelector('.ring-check')).not.toBeNull();
      TestBed.resetTestingModule();
    }
  });
});

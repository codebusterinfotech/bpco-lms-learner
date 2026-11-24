// OP95: Enter / Space on a non-button clickable runs its click once; mouse clicks behave as before.
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { KeyActivateDirective } from './key-activate.directive';

@Component({
  imports: [KeyActivateDirective],
  template: `
    <div class="card" role="button" tabindex="0" appKeyActivate (click)="opened = opened + 1">
      <button type="button" class="inner" (click)="inner = inner + 1; $event.stopPropagation()">Delete</button>
    </div>
  `,
})
class HostComponent {
  opened = 0;
  inner = 0;
}

@Component({
  imports: [KeyActivateDirective],
  template: `
    <div class="row" role="button" tabindex="0" appKeyActivate (click)="opened = opened + 1">
      <span class="chevron" role="button" tabindex="0" appKeyActivate (click)="toggled = toggled + 1; $event.stopPropagation()">›</span>
    </div>
  `,
})
class NestedComponent {
  opened = 0;
  toggled = 0;
}

describe('KA OP95 KeyActivateDirective', () => {
  function render() {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const el = fixture.nativeElement as HTMLElement;
    return { host: fixture.componentInstance, card: el.querySelector('.card') as HTMLElement, inner: el.querySelector('.inner') as HTMLElement };
  }
  const key = (target: HTMLElement, k: string, repeat = false) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, repeat });
    target.dispatchEvent(e);
    return e;
  };

  it('KA-01 Enter and Space on the element run its click once each, and stop the page scrolling', () => {
    const { host, card } = render();
    const enter = key(card, 'Enter');
    const space = key(card, ' ');
    expect(host.opened).toBe(2);
    expect(enter.defaultPrevented).toBe(true);
    expect(space.defaultPrevented).toBe(true);
  });

  it('KA-02 a held key (repeat) and other keys do nothing', () => {
    const { host, card } = render();
    key(card, 'Enter', true);
    key(card, 'a');
    key(card, 'Tab');
    expect(host.opened).toBe(0);
  });

  it('KA-03 keys on an inner button never also run the outer action', () => {
    const { host, inner } = render();
    const e = key(inner, 'Enter');
    expect(host.opened).toBe(0);
    expect(e.defaultPrevented).toBe(false);
  });

  it('KA-04 a mouse click runs the action once and leaves no focus on the element, as before', () => {
    const { host, card } = render();
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    card.focus(); // what the browser does on mousedown for a tabindex element
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(host.opened).toBe(1);
    expect(document.activeElement).not.toBe(card);
  });

  it('KA-06 a mouse click inside a focusable panel leaves focus on the panel, as before', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const panel = document.createElement('div');
    panel.tabIndex = -1;
    panel.appendChild(fixture.nativeElement);
    document.body.appendChild(panel);
    const card = (fixture.nativeElement as HTMLElement).querySelector('.card') as HTMLElement;
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    card.focus();
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(fixture.componentInstance.opened).toBe(1);
    expect(document.activeElement).toBe(panel);
  });

  it('KA-07 a mouse click on an inner clickable never moves focus to a parent that is focusable only through OP95', () => {
    TestBed.configureTestingModule({ imports: [NestedComponent] });
    const fixture = TestBed.createComponent(NestedComponent);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const chevron = (fixture.nativeElement as HTMLElement).querySelector('.chevron') as HTMLElement;
    chevron.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    chevron.focus();
    chevron.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(fixture.componentInstance.toggled).toBe(1);
    expect(fixture.componentInstance.opened).toBe(0);
    expect(document.activeElement).toBe(document.body);
  });

  it('KA-05 focus that came from the keyboard stays after Enter', () => {
    const { host, card } = render();
    card.focus();
    key(card, 'Enter');
    expect(host.opened).toBe(1);
    expect(document.activeElement).toBe(card);
  });
});

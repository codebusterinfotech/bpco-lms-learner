// OP115 / OP119: learner bell gets fresh notices without any open connection or timer.
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { LearnerApiClient } from '../data/learner-api.client';
import type { Notification } from '../models/learner.models';
import { NotificationsBellComponent, REFETCH_AFTER_MS } from './notifications-bell.component';

const note = (over: Partial<Notification> = {}): Notification => ({
  id: 'n1', event_key: 'enrolment_created', title: 'New course assigned', body: 'You have been enrolled.', icon: '',
  priority: 'normal', action_url: '/courses/e1', action_label: '', metadata: {}, is_read: false, read_at: null,
  created_at: new Date().toISOString(), ...over,
});

describe('NotificationsBellComponent (OP115 / OP119)', () => {
  let api: { getNotifications: ReturnType<typeof vi.fn>; markAllNotificationsRead: ReturnType<typeof vi.fn>; markNotificationRead: ReturnType<typeof vi.fn> };

  const mount = async () => {
    const f = TestBed.createComponent(NotificationsBellComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  };
  const q = (f: { nativeElement: HTMLElement }, sel: string) => f.nativeElement.querySelector(sel) as HTMLElement | null;
  const openBell = async (f: Awaited<ReturnType<typeof mount>>) => {
    (q(f, '.icon-btn') as HTMLButtonElement).click();
    await f.whenStable();
    f.detectChanges();
  };
  const setVisibility = (v: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    api = {
      getNotifications: vi.fn().mockResolvedValue({ data: [note()], unread_count: 30, pagination: {} }),
      markAllNotificationsRead: vi.fn().mockResolvedValue({ marked_read_count: 30, unread_count: 0 }),
      markNotificationRead: vi.fn().mockResolvedValue({ unread_count: 29 }),
    };
    TestBed.configureTestingModule({
      imports: [NotificationsBellComponent],
      providers: [
        provideRouter([]),
        { provide: LearnerApiClient, useValue: api },
        { provide: AuthService, useValue: { unreadNotificationCount: signal(0) } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('OP115: the badge shows the server unread count, not just the loaded page', async () => {
    const f = await mount();
    expect(q(f, '.badge')?.textContent?.trim()).toBe('30');
  });

  it('OP119: opening the bell fetches the list again', async () => {
    const f = await mount();
    expect(api.getNotifications).toHaveBeenCalledTimes(1);
    api.getNotifications.mockResolvedValueOnce({ data: [note({ id: 'n2', title: 'Certificate earned', event_key: 'certificate_issued' }), note()], unread_count: 31, pagination: {} });
    await openBell(f);
    expect(api.getNotifications).toHaveBeenCalledTimes(2);
    expect(f.nativeElement.textContent).toContain('Certificate earned');
    expect(q(f, '.badge')?.textContent?.trim()).toBe('31');
  });

  it('OP119: coming back to the tab fetches again, but not more than once per 30 s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const f = await mount();
    setVisibility('hidden');
    setVisibility('visible');
    expect(api.getNotifications).toHaveBeenCalledTimes(1); // just loaded
    vi.setSystemTime(Date.now() + REFETCH_AFTER_MS + 1);
    setVisibility('visible');
    await f.whenStable();
    expect(api.getNotifications).toHaveBeenCalledTimes(2);
  });

  it('OP115: "Mark all read" that fails puts the unread state back and says so', async () => {
    api.markAllNotificationsRead.mockRejectedValueOnce(new Error('offline'));
    const f = await mount();
    await openBell(f);
    (q(f, '.nb-markall') as HTMLButtonElement).click();
    await f.whenStable();
    f.detectChanges();
    expect(q(f, '.nb-error')?.textContent).toContain('Could not mark all as read');
    expect(q(f, '.badge')?.textContent?.trim()).toBe('30');
    expect(f.nativeElement.querySelectorAll('.nb-item--unread').length).toBe(1);
  });

  it('OP115: certificate and reminder notices get their own icon; the button uses the API label', async () => {
    api.getNotifications.mockResolvedValue({
      data: [
        note({ id: 'c', event_key: 'certificate_issued', title: 'Certificate earned', action_url: '/certificates/X', action_label: 'View certificate' }),
        note({ id: 'r', event_key: 'enrolment_reminder', title: 'Reminder', action_label: 'Continue course' }),
      ],
      unread_count: 2, pagination: {},
    });
    const f = await mount();
    await openBell(f);
    const icons = Array.from(f.nativeElement.querySelectorAll('.nb-item-ico')).map((e) => (e as HTMLElement).textContent?.trim());
    expect(icons).toEqual(['🎓', '⏳']);
    (f.nativeElement.querySelectorAll('.nb-item')[0] as HTMLButtonElement).click();
    f.detectChanges();
    expect(q(f, '.nb-modal-btn--primary')?.textContent?.trim()).toBe('View certificate');
    expect(api.markNotificationRead).toHaveBeenCalledWith('c');
  });
});

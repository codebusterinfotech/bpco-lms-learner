// LF9 (user 1a, 2a, 3a): a returning learner continues where they stopped, with a small note
// and a way to start from the beginning; a finished video, or one stopped in its last 10 seconds,
// starts from the beginning; the save sends where they are, not only the furthest point.
import { TestBed } from '@angular/core/testing';
import { VideoViewerComponent } from './video-viewer.component';

interface Sent { method?: string; value?: unknown }

describe('VideoViewerComponent resume (LF9)', () => {
  const setup = (o: { position: number; maxSeen: number; completed?: boolean; duration?: number }) => {
    TestBed.configureTestingModule({ imports: [VideoViewerComponent] });
    const fixture = TestBed.createComponent(VideoViewerComponent);
    fixture.componentRef.setInput('content', { playback_url: 'https://iframe.mediadelivery.net/embed/1/abc', duration_seconds: o.duration ?? 300 } as never);
    fixture.componentRef.setInput('progress', { position_seconds: o.position, max_seen_seconds: o.maxSeen } as never);
    fixture.componentRef.setInput('completed', !!o.completed);
    fixture.detectChanges();
    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    const sent: Sent[] = [];
    vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation((m: unknown) => { sent.push(JSON.parse(String(m)) as Sent); });
    const player = (event: string, value?: unknown, source: Window | null = iframe.contentWindow) => {
      window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ context: 'player.js', event, value }), source }));
      fixture.detectChanges();
    };
    const seeks = () => sent.filter((s) => s.method === 'setCurrentTime').map((s) => s.value);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const maxSeen = () => (fixture.componentInstance as unknown as { maxSeen: () => number }).maxSeen();
    return { fixture, player, seeks, text, maxSeen };
  };

  afterEach(() => TestBed.resetTestingModule());

  it('V-01 continues from where the learner stopped and says so', () => {
    const t = setup({ position: 125, maxSeen: 200 });
    t.player('ready');
    expect(t.seeks()).toEqual([125]);
    expect(t.text()).toContain('Continuing from 2:05');
    expect(t.text()).toContain('Start from beginning');
  });

  it('V-02 a finished video starts from the beginning, with no note', () => {
    const t = setup({ position: 125, maxSeen: 300, completed: true });
    t.player('ready');
    expect(t.seeks()).toEqual([]);
    expect(t.text()).not.toContain('Continuing from');
  });

  it('V-03 stopped in the last 10 seconds: starts from the beginning', () => {
    const t = setup({ position: 295, maxSeen: 295 });
    t.player('ready');
    expect(t.seeks()).toEqual([]);
  });

  it('V-04 "Start from beginning" jumps to 0:00 and hides the note', () => {
    const t = setup({ position: 125, maxSeen: 200 });
    t.player('ready');
    (t.fixture.nativeElement.querySelector('.vid-resume button') as HTMLButtonElement).click();
    t.fixture.detectChanges();
    expect(t.seeks()).toEqual([125, 0]);
    expect(t.text()).not.toContain('Continuing from');
  });

  it('V-04b the note goes away once the learner presses play', () => {
    const u = setup({ position: 60, maxSeen: 60 });
    u.player('ready');
    expect(u.text()).toContain('Continuing from 1:00');
    u.player('play');
    expect(u.text()).not.toContain('Continuing from');
  });

  it('V-05 the save sends where the learner is now, and the furthest point separately', () => {
    const t = setup({ position: 125, maxSeen: 200 });
    const saves: { position_seconds: number; max_seen_seconds: number }[] = [];
    t.fixture.componentInstance.positionSave.subscribe((b) => saves.push(b as never));
    t.player('timeupdate', { seconds: 150, duration: 300 });
    expect(saves.at(-1)).toMatchObject({ position_seconds: 150, max_seen_seconds: 200 });
  });

  it('V-06 SEC75 a message from any other window is ignored; the player frame still moves progress', () => {
    const t = setup({ position: 0, maxSeen: 0 });
    t.player('timeupdate', { seconds: 290, duration: 300 }, window); // another page posting into this tab
    t.player('ended', undefined, null);
    expect(t.maxSeen()).toBe(0);
    t.player('timeupdate', { seconds: 12, duration: 300 });
    expect(t.maxSeen()).toBe(12);
  });
});

// OP199 (DEC-218 Q8, user 2026-12-04: wait 10 s): a player that says nothing is not watching. No clock
// stands in for it; the learner sees a message with Try again, and nothing is saved as watched.
describe('VideoViewerComponent player that says nothing (OP199)', () => {
  const MSG = "This video can't play right now. Check your connection and press Try again.";
  const setup = () => {
    TestBed.configureTestingModule({ imports: [VideoViewerComponent] });
    const fixture = TestBed.createComponent(VideoViewerComponent);
    fixture.componentRef.setInput('content', { playback_url: 'https://iframe.mediadelivery.net/embed/1/abc', duration_seconds: 300 } as never);
    fixture.componentRef.setInput('progress', { position_seconds: 0, max_seen_seconds: 0 } as never);
    fixture.detectChanges();
    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => undefined);
    const saves: { max_seen_seconds: number; played_seconds: number }[] = [];
    fixture.componentInstance.positionSave.subscribe((b) => saves.push(b as never));
    const frameLoaded = () => { (fixture.componentInstance as unknown as { onFrameLoad(): void }).onFrameLoad(); fixture.detectChanges(); };
    const after = (ms: number) => { vi.advanceTimersByTime(ms); fixture.detectChanges(); };
    const player = (event: string, value?: unknown) => {
      window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ context: 'player.js', event, value }), source: iframe.contentWindow }));
      fixture.detectChanges();
    };
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const tryAgain = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.vid-cant button');
    return { fixture, iframe, saves, frameLoaded, after, player, text, tryAgain };
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); });

  it('V-07 after 10 s with no word from the player: the message and Try again show, and nothing is saved as watched', () => {
    const t = setup();
    t.frameLoaded();
    t.after(9_000);
    expect(t.text()).not.toContain(MSG);
    t.after(1_000);
    expect(t.text()).toContain(MSG);
    expect(t.tryAgain()?.textContent?.trim()).toBe('Try again');
    t.after(60_000);
    expect(t.saves.filter((s) => s.max_seen_seconds > 0 || s.played_seconds > 0)).toEqual([]);
  });

  it('V-08 Try again reloads the player and hides the message; it comes back if the player is still silent', () => {
    const t = setup();
    t.frameLoaded();
    t.after(10_000);
    const before = t.iframe.getAttribute('src');
    t.tryAgain()!.click();
    t.fixture.detectChanges();
    expect(t.text()).not.toContain(MSG);
    expect(t.iframe.getAttribute('src')).not.toBe(before);
    t.frameLoaded();
    t.after(10_000);
    expect(t.text()).toContain(MSG);
  });

  it('V-09 a slow player that answers after the message: the message goes away and stays away', () => {
    const t = setup();
    t.frameLoaded();
    t.after(10_000);
    expect(t.text()).toContain(MSG);
    t.player('ready');
    expect(t.text()).not.toContain(MSG);
    t.after(30_000);
    expect(t.text()).not.toContain(MSG);
  });
});

// OP200 (DEC-218 Q10 item 2, user 2026-12-04 a): the percent shown is what the server counts: only
// time really played, never a drag; and when the server counted less, the bar goes down to it.
describe('VideoViewerComponent percent the server counts (OP200)', () => {
  const setup = () => {
    TestBed.configureTestingModule({ imports: [VideoViewerComponent] });
    const fixture = TestBed.createComponent(VideoViewerComponent);
    fixture.componentRef.setInput('content', { playback_url: 'https://iframe.mediadelivery.net/embed/1/abc', duration_seconds: 300 } as never);
    fixture.componentRef.setInput('progress', { position_seconds: 0, max_seen_seconds: 0 } as never);
    fixture.detectChanges();
    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => undefined);
    const shown: number[] = [];
    fixture.componentInstance.engagementChange.subscribe((p) => shown.push(p));
    const saves: object[] = [];
    fixture.componentInstance.positionSave.subscribe((b) => saves.push(b));
    const at = (seconds: number) => {
      window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ context: 'player.js', event: 'timeupdate', value: { seconds, duration: 300 } }), source: iframe.contentWindow }));
    };
    return { fixture, shown, saves, at };
  };
  afterEach(() => TestBed.resetTestingModule());

  it('V-10 a drag to near the end adds nothing to the percent; playing on adds', () => {
    const t = setup();
    t.at(0); t.at(1); t.at(2); t.at(3); // 3 seconds played
    expect(t.shown.at(-1)).toBeCloseTo(1, 5);
    t.at(290); // dragged
    expect(t.shown.at(-1)).toBeCloseTo(1, 5);
    t.at(291); t.at(292); t.at(293); // 3 more seconds played
    expect(t.shown.at(-1)).toBeCloseTo(2, 5);
  });

  it('V-11 when the server counted less than was sent, the percent goes down to it; otherwise nothing changes', () => {
    const t = setup();
    for (let s = 0; s <= 30; s++) t.at(s); // 30 seconds played
    t.fixture.componentInstance.flushPosition();
    const sent = t.saves.at(-1)!;
    const v = t.fixture.componentInstance;
    expect(v.serverCount({ counted_seconds: 30 } as never, sent as never)).toBeNull();
    expect(v.serverCount({ counted_seconds: 15 } as never, sent as never)).toBeCloseTo(5, 5);
    t.at(31); // playing on starts from the server's number
    expect(t.shown.at(-1)).toBeCloseTo(16 / 3, 5);
  });
});

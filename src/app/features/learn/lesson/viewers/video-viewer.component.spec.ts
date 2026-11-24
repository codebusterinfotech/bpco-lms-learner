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

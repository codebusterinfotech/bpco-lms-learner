// OP182 (DEC-222 answer 2a): a YouTube lesson counts only the seconds really played, like video: a
// drag or seek adds nothing, and the bar follows what the server counted.
// OP181 (DEC-222 answer 4): no blind timer when tracking is blocked; after 10 s a message with
// Try again, and nothing counts.
import { TestBed } from '@angular/core/testing';
import type { PositionSaveBody } from '../../models/learner.models';
import { YoutubeViewerComponent } from './youtube-viewer.component';

interface FakePlayer { t: number; d: number; onStateChange?: (e: { data: number }) => void; onReady?: () => void }

describe('YoutubeViewerComponent (OP182, OP181)', () => {
  let fake: FakePlayer;

  /** A YouTube IFrame API stand-in: the player's time is whatever the test sets. */
  const installYt = () => {
    (window as unknown as { YT?: unknown }).YT = {
      PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 },
      Player: class {
        constructor(_el: HTMLElement, opts: { events?: { onReady?: () => void; onStateChange?: (e: { data: number }) => void } }) {
          fake.onStateChange = opts.events?.onStateChange;
          fake.onReady = opts.events?.onReady;
          setTimeout(() => fake.onReady?.());
        }
        getCurrentTime() { return fake.t; }
        getDuration() { return fake.d; }
        destroy() { /* nothing */ }
      },
    };
  };

  const setup = async (o: { duration?: number | null; seen?: number; yt?: boolean } = {}) => {
    fake = { t: 0, d: 100 };
    if (o.yt !== false) installYt();
    else delete (window as unknown as { YT?: unknown }).YT;
    TestBed.configureTestingModule({ imports: [YoutubeViewerComponent] });
    const fixture = TestBed.createComponent(YoutubeViewerComponent);
    fixture.componentRef.setInput('content', { video_id: 'abcdefghijk', duration_seconds: o.duration === undefined ? 100 : o.duration, min_watch_percent: 90 });
    fixture.componentRef.setInput('progress', { status: 'in_progress', time_spent_seconds: 0, first_accessed_at: null, last_accessed_at: null, max_percent: 0, max_seen_seconds: o.seen ?? 0 } as never);
    const percents: number[] = [];
    const saves: PositionSaveBody[] = [];
    fixture.componentInstance.engagementChange.subscribe((p) => percents.push(p));
    fixture.componentInstance.positionSave.subscribe((b) => saves.push(b));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const start = async () => {
      (el.querySelector('.yt-poster') as HTMLButtonElement).click();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(10);
      fixture.detectChanges();
    };
    /** The player plays from `from` for `seconds` of real time at normal speed. */
    const play = async (from: number, seconds: number) => {
      fake.t = from;
      fake.onStateChange?.({ data: 1 });
      for (let s = 0; s < seconds; s += 2) {
        await vi.advanceTimersByTimeAsync(2000);
        fake.t = Math.min(fake.d, fake.t + 2);
      }
      await vi.advanceTimersByTimeAsync(2000);
    };
    const last = () => percents[percents.length - 1] ?? 0;
    return { fixture, el, start, play, last, saves, percents };
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    delete (window as unknown as { YT?: unknown }).YT;
  });

  it('Y-01 OP182 a seek to the end counts nothing; only the seconds played count', async () => {
    const v = await setup();
    await v.start();
    await v.play(0, 6); // about 6 s really played
    await v.play(95, 2); // the learner drags to 95 s and plays on
    expect(v.last()).toBeLessThan(20);
    v.fixture.componentInstance.flushPosition();
    const sent = v.saves[v.saves.length - 1] as { played_seconds?: number };
    const played = v.saves.reduce((n, b) => n + ((b as { played_seconds?: number }).played_seconds ?? 0), 0);
    expect(sent).toHaveProperty('played_seconds');
    expect(played).toBeLessThan(20);
  });

  it('Y-07 OP182 a jump made while paused or buffering counts nothing when playing goes on', async () => {
    const v = await setup();
    await v.start();
    await v.play(0, 6);
    const before = v.last();
    fake.onStateChange?.({ data: 2 }); // paused (or buffering after a jump)
    await vi.advanceTimersByTimeAsync(10_000);
    await v.play(fake.t + 15, 2); // jumped 15 s ahead, then plays on
    expect(v.last() - before).toBeLessThan(6); // the 2 s played after it, not the 15 s jumped
  });

  it('Y-02 OP182 normal playing counts at real speed', async () => {
    const v = await setup();
    await v.start();
    await v.play(0, 40);
    expect(v.last()).toBeGreaterThanOrEqual(38);
    expect(v.last()).toBeLessThanOrEqual(44);
  });

  it('Y-03 OP182 when the server counted less, the percent goes down to it', async () => {
    const v = await setup();
    await v.start();
    await v.play(0, 20);
    v.fixture.componentInstance.flushPosition();
    const sent = v.saves[v.saves.length - 1];
    const viewer = v.fixture.componentInstance as unknown as { serverCount?: (r: object, b: PositionSaveBody) => number | null };
    const pct = viewer.serverCount?.({ counted_seconds: 5, length_seconds: 100, percent: 5, required_percent: 90, ready: false }, sent);
    expect(pct).toBeCloseTo(5, 0);
  });

  it('Y-04 OP182 a returning learner starts from what the server counted', async () => {
    const v = await setup({ seen: 30 });
    expect(v.last()).toBeCloseTo(30, 0);
  });

  it('Y-05 OP181 with YouTube tracking blocked: nothing counts, and after 10 s a message with Try again', async () => {
    const v = await setup({ yt: false });
    await v.start();
    await vi.advanceTimersByTimeAsync(9000);
    v.fixture.detectChanges();
    expect(v.el.textContent).not.toContain("We can't track your watching");
    await vi.advanceTimersByTimeAsync(2000);
    v.fixture.detectChanges();
    expect(v.el.textContent).toContain("We can't track your watching on this video. Turn off any ad or tracking blocker for this site, then press Try again.");
    expect(v.el.querySelector('.yt-cant button')?.textContent?.trim()).toBe('Try again');
    await vi.advanceTimersByTimeAsync(120_000); // the old blind timer reached 90% in about 2 minutes
    expect(v.last()).toBe(0);
  });

  it('Y-06 OP181 the message hides by itself when tracking starts late', async () => {
    const v = await setup({ yt: false });
    await v.start();
    await vi.advanceTimersByTimeAsync(11_000);
    v.fixture.detectChanges();
    expect(v.el.querySelector('.yt-cant')).not.toBeNull();
    const frame = v.el.querySelector('iframe') as HTMLIFrameElement;
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 1, duration: 100 } }), source: frame.contentWindow }));
    v.fixture.detectChanges();
    expect(v.el.querySelector('.yt-cant')).toBeNull();
  });
});

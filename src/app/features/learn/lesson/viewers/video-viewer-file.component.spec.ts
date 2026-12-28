// SW47: a video file from the LMS itself (no Bunny) plays in the browser's own player and is counted.
import { TestBed } from '@angular/core/testing';
import { PLAYER_SILENT_MS, VideoViewerComponent } from './video-viewer.component';

describe('SW47 VideoViewerComponent with a video file', () => {
  const setup = (o: { url?: string; position?: number; maxSeen?: number } = {}) => {
    TestBed.configureTestingModule({ imports: [VideoViewerComponent] });
    const fixture = TestBed.createComponent(VideoViewerComponent);
    fixture.componentRef.setInput('content', { playback_url: o.url ?? '/uploads/t/w1/videos/a.mp4', duration_seconds: 30 } as never);
    fixture.componentRef.setInput('progress', { position_seconds: o.position ?? 0, max_seen_seconds: o.maxSeen ?? 0 } as never);
    const engagement: number[] = [];
    const saves: { played_seconds?: number; max_seen_seconds?: number }[] = [];
    fixture.componentInstance.engagementChange.subscribe((v) => engagement.push(v));
    fixture.componentInstance.positionSave.subscribe((b) => saves.push(b as never));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const video = root.querySelector('video') as HTMLVideoElement;
    if (video) Object.defineProperty(video, 'duration', { value: 30, configurable: true });
    const at = (event: string, seconds?: number) => {
      if (seconds != null) video.currentTime = seconds;
      video.dispatchEvent(new Event(event));
      fixture.detectChanges();
    };
    return { fixture, root, video, at, engagement, saves };
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); });

  it('VF-01 SW47: a file plays in a video element, a Bunny link stays in its frame', () => {
    const file = setup();
    expect(file.video.getAttribute('src')).toBe('/uploads/t/w1/videos/a.mp4');
    expect(file.video.controls).toBe(true);
    expect(file.root.querySelector('iframe')).toBeNull();
    TestBed.resetTestingModule();
    const bunny = setup({ url: 'https://iframe.mediadelivery.net/embed/1/abc' });
    expect(bunny.video).toBeNull();
    expect(bunny.root.querySelector('iframe')).not.toBeNull();
  });

  it('VF-02 SW47: seconds really played count, a jump adds nothing, the end is saved', () => {
    const t = setup();
    t.at('loadedmetadata');
    t.at('timeupdate', 0);
    for (let s = 1; s <= 15; s++) t.at('timeupdate', s);
    expect(t.engagement.at(-1)).toBeCloseTo(50);
    t.at('timeupdate', 28);
    expect(t.engagement.at(-1)).toBeCloseTo(50);
    t.at('timeupdate', 29);
    t.at('ended', 30);
    expect(t.saves.at(-1)?.max_seen_seconds).toBe(30);
    expect(t.saves.reduce((n, s) => n + (s.played_seconds ?? 0), 0)).toBeCloseTo(17);
  });

  it('VF-03 SW47: no "can\'t play" message once the file is read; continues where the learner stopped', () => {
    const t = setup({ position: 12, maxSeen: 12 });
    t.at('loadedmetadata');
    vi.advanceTimersByTime(PLAYER_SILENT_MS + 1000);
    t.fixture.detectChanges();
    expect(t.root.querySelector('.vid-cant')).toBeNull();
    expect(t.video.currentTime).toBe(12);
    expect(t.root.textContent).toContain('Continuing from 0:12');
    (t.root.querySelector('.vid-resume button') as HTMLButtonElement).click();
    expect(t.video.currentTime).toBe(0);
  });

  it('VF-04 SW47: a file that fails shows the message at once; "Try again" loads it again', () => {
    const t = setup();
    t.at('error');
    expect(t.root.querySelector('.vid-cant')).not.toBeNull();
    (t.root.querySelector('.vid-cant button') as HTMLButtonElement).click();
    t.fixture.detectChanges();
    expect(t.root.querySelector('.vid-cant')).toBeNull();
    expect(t.video.getAttribute('src')).toBe('/uploads/t/w1/videos/a.mp4?retry=1');
  });
});

// OP200 (DEC-218 Q10 item 2, user 2026-12-04 a): the audio percent is what the server counts: only
// time really listened, never a seek or a skip; when the server counted less, the bar goes down to it.
import { TestBed } from '@angular/core/testing';
import { AudioViewerComponent } from './audio-viewer.component';

describe('AudioViewerComponent percent the server counts (OP200)', () => {
  const setup = () => {
    TestBed.configureTestingModule({ imports: [AudioViewerComponent] });
    const fixture = TestBed.createComponent(AudioViewerComponent);
    fixture.componentRef.setInput('content', { storage_url: 'https://cdn.test/a.mp3', duration_seconds: 100, waveform_peaks: [] } as never);
    fixture.componentRef.setInput('progress', { position_seconds: 0, max_seen_seconds: 0 } as never);
    fixture.detectChanges();
    const audio = fixture.nativeElement.querySelector('audio') as HTMLAudioElement;
    let now = 0;
    Object.defineProperty(audio, 'duration', { configurable: true, get: () => 100 });
    Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => now, set: (v: number) => { now = v; } });
    audio.dispatchEvent(new Event('loadedmetadata'));
    const shown: number[] = [];
    fixture.componentInstance.engagementChange.subscribe((p) => shown.push(p));
    const saves: object[] = [];
    fixture.componentInstance.positionSave.subscribe((b) => saves.push(b));
    const at = (seconds: number) => { now = seconds; audio.dispatchEvent(new Event('timeupdate')); };
    const skip = (delta: number) => (fixture.componentInstance as unknown as { skip(d: number): void }).skip(delta);
    return { fixture, shown, saves, at, skip };
  };
  afterEach(() => TestBed.resetTestingModule());

  it('A-01 skipping forward adds nothing to the percent; listening on adds', () => {
    const t = setup();
    t.at(0); t.at(1); t.at(2); // 2 seconds listened
    expect(t.shown.at(-1)).toBeCloseTo(2, 5);
    t.skip(15);
    t.skip(15);
    expect(t.shown.at(-1)).toBeCloseTo(2, 5);
    t.at(33); t.at(34); // 2 more seconds listened after the skips
    expect(t.shown.at(-1)).toBeCloseTo(4, 5);
  });

  it('A-02 when the server counted less than was sent, the percent goes down to it; otherwise nothing changes', () => {
    const t = setup();
    for (let s = 0; s <= 40; s++) t.at(s); // 40 seconds listened
    t.fixture.componentInstance.flushPosition();
    const sent = t.saves.at(-1)!;
    const a = t.fixture.componentInstance;
    expect(a.serverCount({ counted_seconds: 40 } as never, sent as never)).toBeNull();
    expect(a.serverCount({ counted_seconds: 25 } as never, sent as never)).toBeCloseTo(25, 5);
    t.at(41);
    expect(t.shown.at(-1)).toBeCloseTo(26, 5);
  });
});

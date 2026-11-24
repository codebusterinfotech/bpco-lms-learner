// OP114: the learner certificate preview shows the API-drawn image (one design).
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { LearnerApiClient } from '../data/learner-api.client';
import { CertPreviewComponent, MOCK_CERTIFICATE_PREVIEW } from './cert-preview.component';

describe('CertPreviewComponent (OP114)', () => {
  let api: { certificateDownloadReturnsPdf: boolean; getCertificatePreview: ReturnType<typeof vi.fn> };

  const mount = async (inputs: { revoked?: boolean; version?: number } = {}) => {
    const f = TestBed.createComponent(CertPreviewComponent);
    f.componentRef.setInput('certId', 'CERT-ACME-2026-KEM8QXG6');
    f.componentRef.setInput('learnerName', 'Learner Demo');
    if (inputs.revoked != null) f.componentRef.setInput('revoked', inputs.revoked);
    if (inputs.version != null) f.componentRef.setInput('version', inputs.version);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  };
  const box = (f: { nativeElement: HTMLElement }) => f.nativeElement.querySelector('[data-testid="cert-preview"]') as HTMLElement;

  beforeEach(() => {
    api = { certificateDownloadReturnsPdf: true, getCertificatePreview: vi.fn() };
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview');
    globalThis.URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({ imports: [CertPreviewComponent], providers: [{ provide: LearnerApiClient, useValue: api }] });
  });

  it('OP114: shows the API image with the re-issue version in the request', async () => {
    api.getCertificatePreview.mockResolvedValue({ kind: 'ready', blob: new Blob(['x'], { type: 'image/png' }) });
    const f = await mount({ version: 3 });
    expect(api.getCertificatePreview).toHaveBeenCalledWith('CERT-ACME-2026-KEM8QXG6', 3);
    expect(box(f).dataset['state']).toBe('ready');
    const img = box(f).querySelector('img')!;
    expect(img.getAttribute('src')).toBe('blob:preview');
    expect(img.getAttribute('alt')).toBe('Certificate for Learner Demo');
  });

  it('OP114: while the API is still drawing (202) it says so, then shows the image', async () => {
    vi.useFakeTimers();
    api.getCertificatePreview
      .mockResolvedValueOnce({ kind: 'generating', retryMs: 5000 })
      .mockResolvedValueOnce({ kind: 'ready', blob: new Blob(['x']) });
    const f = TestBed.createComponent(CertPreviewComponent);
    f.componentRef.setInput('certId', 'CERT-ACME-2026-KEM8QXG6');
    f.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    f.detectChanges();
    expect(box(f).dataset['state']).toBe('generating');
    expect(f.nativeElement.textContent).toContain('Preparing your certificate');
    await vi.advanceTimersByTimeAsync(5000);
    f.detectChanges();
    expect(box(f).dataset['state']).toBe('ready');
    vi.useRealTimers();
  });

  it('OP114: revoked shows a plain note and never asks for the image', async () => {
    const f = await mount({ revoked: true });
    expect(api.getCertificatePreview).not.toHaveBeenCalled();
    expect(box(f).dataset['state']).toBe('revoked');
    expect(box(f).querySelector('img')).toBeNull();
    expect(f.nativeElement.textContent).toContain('This certificate has been revoked');
  });

  it('OP114: a 410 from the API also shows revoked; other errors offer Try again', async () => {
    api.getCertificatePreview.mockRejectedValueOnce(new HttpErrorResponse({ status: 410 }));
    let f = await mount();
    expect(box(f).dataset['state']).toBe('revoked');

    api.getCertificatePreview.mockReset();
    api.getCertificatePreview.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }))
      .mockResolvedValueOnce({ kind: 'ready', blob: new Blob(['x']) });
    f = await mount();
    expect(box(f).dataset['state']).toBe('error');
    (f.nativeElement.querySelector('.cp-retry') as HTMLButtonElement).click();
    await f.whenStable();
    f.detectChanges();
    expect(box(f).dataset['state']).toBe('ready');
  });

  it('OP114: mock mode shows the fixed image drawn by the API layout', async () => {
    api.certificateDownloadReturnsPdf = false;
    const f = await mount();
    expect(api.getCertificatePreview).not.toHaveBeenCalled();
    expect(box(f).querySelector('img')!.getAttribute('src')).toBe(MOCK_CERTIFICATE_PREVIEW);
  });
});

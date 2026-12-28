// SW33: the course completion page without its certificate card (client copy).
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { LearnerApiClient } from '../data/learner-api.client';
import { CompletionComponent } from './completion.component';

describe('SW33 course completion page and its certificate card (learner app)', () => {
  const open = async (hide: boolean, state: 'issued' | 'preparing') => {
    environment.completionHideCertificate = hide;
    const getCertificates = vi.fn(async () => ({
      data: state === 'issued' ? [{ cert_id_text: 'CERT-BPCO-1', course_id: 'c1', signatory_name: null }] : [],
    }));
    const paramMap = convertToParamMap({ enrolmentId: 'e1' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap } } },
        { provide: AuthService, useValue: { me: () => null, currentUser: () => ({ name: 'Asha Patel' }) } },
        {
          provide: LearnerApiClient,
          useValue: {
            getCertificates,
            getCourse: async () => null,
            getCompletionSummary: async () => ({
              enrolment: { id: 'e1', course_id: 'c1', course_title: 'Safety basics', enrolled_at: '2026-12-01T10:00:00Z', completed_at: '2026-12-01T10:45:00Z', duration_days: 1 },
              stats: { lessons_completed: 4, total_lessons: 4, final_quiz: null },
              certificate: { state, available: state === 'issued', generated_at: null, download_url: null, expires_at: null },
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(CompletionComponent);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const text = page.textContent ?? '';
    fixture.destroy();
    return { page, text, getCertificates };
  };

  afterEach(() => {
    environment.completionHideCertificate = false;
  });

  it('CMP-F01 SW33: without the setting the issued certificate, its download and "View all certificates" show', async () => {
    const { text } = await open(false, 'issued');
    expect(text).toContain('Safety basics');
    expect(text).toContain('Your certificate is ready');
    expect(text).toContain('Download PDF');
    expect(text).toContain('View all certificates');
  });

  it('CMP-F02 SW33: with the setting an issued certificate does not show and is not asked for', async () => {
    const { text, getCertificates } = await open(true, 'issued');
    expect(text).toContain('Safety basics');
    expect(text).not.toMatch(/certificate|CERT-|Download PDF/i);
    expect(getCertificates).not.toHaveBeenCalled();
  });

  it('CMP-F03 SW33: "being prepared" shows without the setting and not with it', async () => {
    expect((await open(false, 'preparing')).text).toContain('Your certificate is being prepared');
    TestBed.resetTestingModule();
    const { text } = await open(true, 'preparing');
    expect(text).toContain('Safety basics');
    expect(text).not.toMatch(/certificate/i);
  });
});

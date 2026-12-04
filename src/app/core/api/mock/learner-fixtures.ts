// src/app/core/api/mock/learner-fixtures.ts
// -----------------------------------------------------------------------------
// DEV-ONLY sample data + in-memory mutable state for the Module 4 learner runtime
// mock (see learner-mock.ts for the request matcher). Everything here mirrors the
// CONFIRMED-LIVE /learner/* wire shapes and is typed against the project's own
// contract in features/learn/models/learner.models.ts — no shapes are redefined.
//
// State is module-level and mutable: it persists across requests within a single
// dev session (page reload resets it). All fixtures are DETERMINISTIC — no
// Math.random() is used to build data, so the same enrolments/lessons/questions
// appear on every load. Only wall-clock "now" values (timestamps, timers) move.
//
// Lock state is AUTHORED, not derived from a full drip engine: the sample course
// is presented with exactly one locked lesson (the final lesson, gated behind the
// quiz) so the L13/M13 locked screen is exercisable while the rest of the
// curriculum stays navigable — matching the requested "one locked lesson" sample.
// -----------------------------------------------------------------------------
import type {
  AttemptCore,
  AttemptGetResponse,
  AttemptHistoryResponse,
  AttemptResult,
  AttemptStartResponse,
  CertCountsByStatus,
  CertificateListItem,
  CertificatesListResponse,
  CompleteResponse,
  CompletionMethod,
  CompletionSummaryResponse,
  ContentPayload,
  ContentType,
  CourseCompact,
  CourseDetailResponse,
  DripMode,
  EnrolmentStatus,
  GalleryImage,
  LearnerHomeResponse,
  LessonFetchResponse,
  LessonNode,
  LessonStatus,
  ModuleNode,
  MyCoursesResponse,
  Notification,
  NotificationsResponse,
  Pagination,
  ProgressBase,
  ProgressPayload,
  QuestionForAttempt,
  QuestionType,
  QuizMeta,
  RetryInfo,
  SubmitResponse,
} from '../../../features/learn/models/learner.models';

// -----------------------------------------------------------------------------
// Result envelope shared with learner-mock.ts. A fixture function returns EITHER
// a success ({ status, body }) or an error ({ status, error, message, details? }).
// `'error' in result` cleanly discriminates (success bodies never carry a
// top-level `error` string of their own).
// -----------------------------------------------------------------------------
export interface LearnerOk {
  status: number;
  body?: unknown; // omitted → 204 No Content
}
export interface LearnerErr {
  status: number;
  error: string;
  message: string;
  details?: Record<string, unknown>;
}
export type LearnerResult = LearnerOk | LearnerErr;

const ok = (body?: unknown, status = 200): LearnerOk => ({ status, body });
const noContent = (): LearnerOk => ({ status: 204 });
const err = (
  status: number,
  error: string,
  message: string,
  details?: Record<string, unknown>,
): LearnerErr => (details ? { status, error, message, details } : { status, error, message });

// -----------------------------------------------------------------------------
// Time helpers. Authored dates are captured once at module load (stable within a
// session); "now"-relative fields (overdue, timers) are computed at request time.
// -----------------------------------------------------------------------------
const DAY_MS = 86_400_000;
const LOAD = Date.now();
const iso = (ms: number): string => new Date(ms).toISOString();
const daysFromNow = (n: number): string => iso(LOAD + n * DAY_MS);
const daysAgo = (n: number): string => iso(LOAD - n * DAY_MS);
const nowIso = (): string => new Date().toISOString();

// -----------------------------------------------------------------------------
// Deterministic audio waveform (96 peaks, 0..1), sine-shaped with an amplitude
// envelope. Generated once — never re-randomised.
// -----------------------------------------------------------------------------
function generateWaveform(count: number): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    const carrier = Math.sin(i / 2.3) * 0.5 + 0.5; // 0..1
    const envelope = 0.55 + 0.45 * Math.sin(i / 11); // slow swell
    const v = Math.max(0.06, Math.min(1, carrier * envelope));
    peaks.push(Math.round(v * 100) / 100);
  }
  return peaks;
}
const WAVEFORM: number[] = generateWaveform(96);

// -----------------------------------------------------------------------------
// Long, scrollable HTML for text lessons (h2 + several paragraphs + a list) so
// the "scroll to bottom" engagement gate is genuinely exercisable.
// -----------------------------------------------------------------------------
const TEXT_KEY_CONCEPTS = `
<h2>Key Concepts &amp; Terminology</h2>
<p>Before we dive into the specifics of the Digital Personal Data Protection Act (DPDPA), it helps to build a shared vocabulary. Data protection law is precise about who does what to whose data, and the terms below recur in every subsequent lesson. Take your time — these definitions are the scaffolding for everything that follows.</p>
<p>A <strong>Data Principal</strong> is the individual to whom the personal data relates. In most everyday situations, that is you: a customer, an employee, a patient, or a citizen interacting with a service. The law exists primarily to protect the interests and autonomy of the Data Principal.</p>
<p>A <strong>Data Fiduciary</strong> is any person or organisation that, alone or with others, determines the <em>purpose</em> and <em>means</em> of processing personal data. The word "fiduciary" is deliberate: it signals a relationship of trust and a duty of care toward the Data Principal, not merely a contractual arrangement.</p>
<p>A <strong>Data Processor</strong> processes personal data on behalf of a Data Fiduciary. Cloud hosting providers, payroll bureaus, and analytics vendors are common examples. Processors act on documented instructions and do not decide the purpose of processing themselves.</p>
<h2>The core principles</h2>
<p>The DPDPA is built on a small set of durable principles. You will see these applied again and again across consent flows, retention schedules, and breach response:</p>
<ul>
  <li><strong>Lawful purpose:</strong> personal data may be processed only for a lawful purpose for which the Data Principal has given consent, or for certain legitimate uses.</li>
  <li><strong>Purpose limitation:</strong> data collected for one purpose should not be quietly repurposed for another.</li>
  <li><strong>Data minimisation:</strong> collect only what is necessary for the stated purpose — no speculative hoarding.</li>
  <li><strong>Accuracy:</strong> take reasonable steps to keep personal data correct and up to date.</li>
  <li><strong>Storage limitation:</strong> retain personal data only as long as the purpose requires, then erase it.</li>
  <li><strong>Reasonable security safeguards:</strong> protect data with appropriate technical and organisational measures.</li>
  <li><strong>Accountability:</strong> the Data Fiduciary remains answerable for compliance, and must be able to demonstrate it.</li>
</ul>
<p>As you read on, keep asking yourself a simple question for every scenario: <em>who is the fiduciary, who is the principal, and what is the lawful purpose?</em> If you can answer those three, most of the Act's requirements fall neatly into place. Scroll to the end to mark this lesson complete.</p>
<p>In the next module we will turn these abstract principles into the concrete rights a Data Principal can exercise, and the corresponding obligations a Data Fiduciary must honour — including consent, correction, erasure, and grievance redressal.</p>
`.trim();

const TEXT_EXAM_PREP = `
<h2>Exam Preparation Guide</h2>
<p>You are almost at the assessment. This short guide consolidates the themes most likely to appear in the DPDPA Fundamentals Quiz and offers a strategy for approaching it calmly. Read it end to end — the quiz unlocks the certification lesson that follows.</p>
<p>The quiz has ten questions drawn evenly from the four modules you have completed. Roughly half are single-answer, a few are true/false, and a couple ask you to select every option that applies. There is no trick phrasing; each question maps directly to a concept covered in a lesson.</p>
<h2>What to revise</h2>
<ul>
  <li>The distinction between a <strong>Data Principal</strong>, a <strong>Data Fiduciary</strong>, and a <strong>Data Processor</strong>.</li>
  <li>The rights of a Data Principal: access, correction, erasure, and grievance redressal.</li>
  <li>The role and powers of the <strong>Data Protection Board of India</strong>.</li>
  <li>The additional obligations placed on a <strong>Significant Data Fiduciary</strong>.</li>
  <li>Consent — how it is obtained, and the right to withdraw it at any time.</li>
  <li>Breach response: who must be notified, and how promptly.</li>
</ul>
<p>A practical tip: read each question twice. For "select all that apply" items, evaluate every option independently as true or false rather than hunting for a single best answer — scoring on those questions is all-or-nothing, so a single wrong tick costs the whole question.</p>
<p>You have three attempts and a fifteen-minute time limit, and you need seventy percent to pass. That is comfortably achievable if you have engaged with the material. Breathe, take your time within the limit, and trust the preparation you have done. When you are ready, scroll down and continue to the quiz.</p>
`.trim();

const TEXT_PHISHING = `
<h2>Phishing Awareness</h2>
<p>Phishing remains the single most common way attackers gain a foothold inside an organisation. It works because it targets people, not systems — and no firewall can fully compensate for a convincing email opened at the wrong moment.</p>
<p>A phishing message impersonates someone you trust — a colleague, a bank, an IT helpdesk — and pressures you to act quickly: click a link, open an attachment, or hand over a password. Urgency and authority are the two levers attackers pull hardest.</p>
<h2>How to spot one</h2>
<ul>
  <li>Check the sender's actual address, not just the display name.</li>
  <li>Hover over links before clicking to reveal the true destination.</li>
  <li>Be wary of unexpected attachments, especially archives and macro-enabled documents.</li>
  <li>Treat any message that creates urgency around credentials or payments as suspect.</li>
  <li>When in doubt, verify through a second channel — call the person directly.</li>
</ul>
<p>If you suspect a phishing attempt, do not engage. Report it through the incident reporting process covered in the next lesson, and delete it. Reporting a false alarm is always better than staying silent about a real one. Scroll to the end to mark this lesson complete.</p>
`.trim();

const TEXT_CODE_OF_CONDUCT = `
<h2>Our Code of Conduct</h2>
<p>Every organisation runs on trust, and our Code of Conduct is how we make that trust explicit. It is not a list of ways to get into trouble — it is a shared statement of how we treat each other, our customers, and the wider community.</p>
<p>The Code applies to everyone, at every level, without exception. Leaders carry a special responsibility to model it, but the standard is the same whether you joined today or a decade ago.</p>
<h2>What it covers</h2>
<ul>
  <li>Treating colleagues with respect and maintaining an inclusive workplace.</li>
  <li>Avoiding conflicts of interest, and disclosing them promptly when they arise.</li>
  <li>Protecting confidential and personal information entrusted to us.</li>
  <li>Competing fairly and honestly, and never through misrepresentation.</li>
  <li>Speaking up — raising concerns without fear of retaliation.</li>
</ul>
<p>If you are ever unsure whether an action aligns with the Code, a good test is to ask whether you would be comfortable explaining it openly to a colleague you respect. When the answer is no, pause and seek guidance. Scroll to the end to continue.</p>
`.trim();

// -----------------------------------------------------------------------------
// Content payload factories (keep per-lesson authoring compact + consistent).
// -----------------------------------------------------------------------------
const videoContent = (
  guid: string,
  libraryId: number,
  durationSeconds: number,
  thumbSeed: number,
): ContentPayload => ({
  video: {
    bunny_video_id: guid,
    playback_url: `https://iframe.mediadelivery.net/embed/${libraryId}/${guid}`,
    duration_seconds: durationSeconds,
    thumbnail_url: `https://picsum.photos/seed/${thumbSeed}/640/360`,
  },
});
// Mock PDF lessons all serve one committed 3-page sample so the pdf.js viewer
// actually renders locally (the per-name sample files were never committed, so
// these previously 404'd) and multi-page behaviour (continuous scroll) is
// exercisable. page_count matches the sample.
const PDF_SAMPLE_PAGES = 3;
const pdfContent = (name: string, _pageCount: number, autoCompleteOnLastPage = false): ContentPayload => ({
  pdf: {
    storage_url: `/assets/samples/lesson-sample.pdf`,
    page_count: PDF_SAMPLE_PAGES,
    auto_complete_on_last_page: autoCompleteOnLastPage, // LF29
    thumbnail_url: `https://picsum.photos/seed/${name}/480/640`,
  },
});
const textContent = (html: string): ContentPayload => ({ text: { content_html: html } });
const audioContent = (name: string, durationSeconds: number): ContentPayload => ({
  audio: {
    storage_url: `/assets/samples/${name}.mp3`,
    duration_seconds: durationSeconds,
    waveform_peaks: WAVEFORM,
  },
});
const youtubeContent = (videoId: string): ContentPayload => ({ youtube: { video_id: videoId } });
const linkContent = (url: string, linkTitle: string): ContentPayload => ({
  external_link: { url, link_title: linkTitle },
});
function galleryContent(seedBase: number, captions: (string | null)[]): ContentPayload {
  const images: GalleryImage[] = captions.map((caption, i) => {
    const seed = seedBase + i;
    return {
      id: `img-${seedBase}-${i + 1}`,
      storage_url: `https://picsum.photos/seed/${seed}/1200/800`,
      thumbnail_small_url: `https://picsum.photos/seed/${seed}/160/120`,
      thumbnail_medium_url: `https://picsum.photos/seed/${seed}/320/240`,
      thumbnail_large_url: `https://picsum.photos/seed/${seed}/640/480`,
      caption,
      position: i + 1,
    };
  });
  return { gallery: { images } };
}

// -----------------------------------------------------------------------------
// Mutable fixture model. These internal shapes carry the mutable per-lesson
// progress; the exported builders project them onto the model contract.
// -----------------------------------------------------------------------------
interface FxLesson {
  id: string;
  title: string;
  content_type: ContentType;
  is_required: boolean;
  duration_estimate_minutes: number | null;
  description: string | null;
  status: LessonStatus;
  completion_method: CompletionMethod | null;
  completed_at: string | null;
  best_score_percent: number | null;
  content?: ContentPayload; // present for non-quiz lessons
  quizId?: string; // present for quiz lessons
}
interface FxModule {
  id: string;
  title: string;
  description: string | null;
  lessons: FxLesson[];
}
interface FxCourse {
  id: string;
  title: string;
  slug: string;
  short_description: string;
  full_description_html: string;
  cover_image_url: string | null;
  /** LF50: square thumbnail (optional). */
  thumbnail_url?: string | null;
  duration_estimate_minutes: number | null;
  drip_mode: DripMode;
  completion_rule: 'all_required' | 'percent_of_required';
  certificate_trigger: 'on_completion' | 'on_quiz_pass' | 'manual' | 'none';
  validity_period_days: number | null;
  category: { id: string; name: string };
}
interface FxFinalQuizStats {
  quiz_title: string;
  best_score_percent: number;
  attempt_count: number;
  passed_at: string;
}
interface FxEnrolment {
  id: string;
  status: EnrolmentStatus;
  enrolled_at: string;
  started_at: string | null;
  due_date: string | null;
  last_accessed_at: string | null;
  completed_at: string | null;
  course: FxCourse;
  modules: FxModule[];
  lockedLessonId?: string;
  blockingLessonId?: string;
  finalQuizStats?: FxFinalQuizStats;
}

const GALLERY_CAPTIONS_A: (string | null)[] = [
  'The DPDPA at a glance: scope and applicability',
  'Key roles: Data Principal, Fiduciary, Processor',
  'The consent lifecycle',
  'Rights of the Data Principal',
  'Obligations of a Data Fiduciary',
  null,
];
const GALLERY_CAPTIONS_B: (string | null)[] = [
  'Compliance checklist: consent notices',
  'Compliance checklist: retention schedules',
  'Compliance checklist: breach playbook',
  'Compliance checklist: vendor due diligence',
  'Compliance checklist: grievance redressal',
  'Compliance checklist: annual review',
];

// -----------------------------------------------------------------------------
// ENROLMENTS (mutable). enr-dpdpa is the fully-detailed showcase; the other three
// keep the four home collections non-empty (due-soon/overdue, completed,
// recently-enrolled/not-started).
// -----------------------------------------------------------------------------
export const ENROLMENTS: FxEnrolment[] = [
  {
    id: 'enr-dpdpa',
    status: 'active',
    enrolled_at: daysAgo(30),
    started_at: daysAgo(28),
    due_date: daysFromNow(20),
    last_accessed_at: daysAgo(1),
    completed_at: null,
    lockedLessonId: 'les-14',
    blockingLessonId: 'les-13',
    course: {
      id: 'crs-dpdpa',
      title: 'Data Privacy & DPDPA Fundamentals',
      slug: 'data-privacy-dpdpa',
      short_description:
        'A practical introduction to India’s Digital Personal Data Protection Act and the everyday habits of good data privacy.',
      full_description_html:
        '<p>This course demystifies the Digital Personal Data Protection Act (DPDPA), 2023. Across four modules you will learn who the law protects, the obligations it places on organisations, and how consent, rights, and breach response work in practice — ending with a short assessment and a certification path.</p>',
      cover_image_url: 'https://picsum.photos/seed/dpdpa-cover/1200/675',
      thumbnail_url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'><rect width='1' height='1' fill='%232563eb'/></svg>",
      duration_estimate_minutes: 118,
      drip_mode: 'sequential_lesson',
      completion_rule: 'all_required',
      certificate_trigger: 'on_completion',
      validity_period_days: 365,
      category: { id: 'cat-compliance', name: 'Compliance' },
    },
    modules: [
      {
        id: 'mod-1',
        title: 'Foundations of Data Privacy',
        description: 'Why privacy matters and the vocabulary the rest of the course builds on.',
        lessons: [
          {
            id: 'les-1',
            title: 'What is Data Privacy?',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 7,
            description: 'A short primer on why personal data protection matters.',
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(27),
            best_score_percent: null,
            content: videoContent('a1b2c3d4-1111-4a2b-8c3d-000000000001', 123456, 420, 11),
          },
          {
            id: 'les-2',
            title: 'Key Concepts & Terminology',
            content_type: 'text',
            is_required: true,
            duration_estimate_minutes: 8,
            description: 'Data Principal, Data Fiduciary, Processor — and the core principles.',
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(26),
            best_score_percent: null,
            content: textContent(TEXT_KEY_CONCEPTS),
          },
          {
            id: 'les-3',
            title: 'The DPDPA 2023: An Overview',
            content_type: 'pdf',
            is_required: true,
            duration_estimate_minutes: 15,
            description: 'A guided walkthrough of the Act’s structure.',
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(24),
            best_score_percent: null,
            content: pdfContent('dpdpa-overview', 12),
          },
        ],
      },
      {
        id: 'mod-2',
        title: 'Data Principal Rights',
        description: 'The rights the law grants individuals and how they are exercised.',
        lessons: [
          {
            id: 'les-4',
            title: 'Principles of Processing (Podcast)',
            content_type: 'audio',
            is_required: true,
            duration_estimate_minutes: 6,
            description: 'An audio discussion of the seven processing principles.',
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(20),
            best_score_percent: null,
            content: audioContent('principles-podcast', 382), // LF28: 6 min 22 sec, estimate stays 6 min
          },
          {
            id: 'les-5',
            title: 'Your Rights as a Data Principal',
            content_type: 'youtube',
            is_required: true,
            duration_estimate_minutes: 9,
            description: 'A video explainer of access, correction, erasure and redressal.',
            status: 'in_progress',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: youtubeContent('BXL0IjLU8Vw'),
          },
          {
            id: 'les-6',
            title: 'DPDPA at a Glance (Infographics)',
            content_type: 'gallery',
            is_required: true,
            duration_estimate_minutes: 5,
            description: 'A set of infographics summarising the Act.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: galleryContent(20, GALLERY_CAPTIONS_A),
          },
          {
            id: 'les-7',
            title: 'MeitY Official Resources',
            content_type: 'external_link',
            is_required: true,
            duration_estimate_minutes: 3,
            description: 'Explore the official Ministry resources on data protection.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: linkContent('https://www.meity.gov.in/', 'MeitY — Data Protection resources'),
          },
        ],
      },
      {
        id: 'mod-3',
        title: 'Compliance in Practice',
        description: 'Turning principles into day-to-day organisational practice.',
        lessons: [
          {
            id: 'les-8',
            title: 'Consent Management',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 9,
            description: 'How valid consent is obtained, recorded, and withdrawn.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: videoContent('a1b2c3d4-2222-4a2b-8c3d-000000000008', 123456, 540, 31),
          },
          {
            id: 'les-9',
            title: 'Real-World Case Studies',
            content_type: 'audio',
            is_required: true,
            duration_estimate_minutes: 5,
            description: 'Lessons learned from real data protection incidents.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: audioContent('case-studies', 300),
          },
          {
            id: 'les-10',
            title: 'Compliance Checklist Visuals',
            content_type: 'gallery',
            is_required: false,
            duration_estimate_minutes: 4,
            description: 'Optional: a printable visual compliance checklist.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: galleryContent(40, GALLERY_CAPTIONS_B),
          },
          {
            id: 'les-11',
            title: 'Building a Privacy Program',
            content_type: 'pdf',
            is_required: true,
            duration_estimate_minutes: 12,
            description: 'A blueprint for standing up a privacy program.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: pdfContent('privacy-program', 18, true), // LF29: auto-complete on the last page
          },
        ],
      },
      {
        id: 'mod-4',
        title: 'Assessment & Certification',
        description: 'Check your understanding and earn your certificate.',
        lessons: [
          {
            id: 'les-12',
            title: 'Exam Preparation Guide',
            content_type: 'text',
            is_required: true,
            duration_estimate_minutes: 6,
            description: 'What to revise before the quiz.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: textContent(TEXT_EXAM_PREP),
          },
          {
            id: 'les-13',
            title: 'DPDPA Fundamentals Quiz',
            content_type: 'quiz',
            is_required: true,
            duration_estimate_minutes: 15,
            description: 'A ten-question assessment. Pass mark 70%.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            quizId: 'quiz-dpdpa',
          },
          {
            id: 'les-14',
            title: 'Certification & Next Steps',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 4,
            description: 'Where to go from here and how certification works.',
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: videoContent('a1b2c3d4-3333-4a2b-8c3d-000000000014', 123456, 240, 51),
          },
        ],
      },
    ],
  },

  // --- Overdue active course (Continue Learning + Due Soon/overdue) -----------
  {
    id: 'enr-infosec',
    status: 'active',
    enrolled_at: daysAgo(45),
    started_at: daysAgo(40),
    due_date: daysAgo(4), // overdue
    last_accessed_at: daysAgo(2),
    completed_at: null,
    course: {
      id: 'crs-infosec',
      title: 'Information Security Awareness',
      slug: 'infosec-awareness',
      short_description: 'Everyday security habits every employee needs: threats, passwords, and phishing.',
      full_description_html:
        '<p>Build the security instincts that keep you and the organisation safe: recognising threats, practising good password hygiene, spotting phishing, and reporting incidents.</p>',
      // Intentionally null: exercises the branded-gradient fallback for course
      // covers (the other three courses carry a real cover_image_url). This course
      // appears in Continue Learning, My Courses, and the course shell, so the
      // gradient path is visibly verifiable on every cover surface.
      cover_image_url: null,
      duration_estimate_minutes: 34,
      drip_mode: 'free',
      completion_rule: 'all_required',
      certificate_trigger: 'on_completion',
      validity_period_days: 365,
      category: { id: 'cat-security', name: 'Security' },
    },
    modules: [
      {
        id: 'mod-is1',
        title: 'Core Concepts',
        description: null,
        lessons: [
          {
            id: 'les-is1',
            title: 'Threats & Attack Vectors',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 8,
            description: null,
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(38),
            best_score_percent: null,
            content: videoContent('b2c3d4e5-1111-4a2b-8c3d-000000000101', 222001, 480, 61),
          },
          {
            id: 'les-is2',
            title: 'Password Hygiene',
            content_type: 'pdf',
            is_required: true,
            duration_estimate_minutes: 6,
            description: null,
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(36),
            best_score_percent: null,
            content: pdfContent('password-hygiene', 10),
          },
          {
            id: 'les-is3',
            title: 'Phishing Awareness',
            content_type: 'text',
            is_required: true,
            duration_estimate_minutes: 7,
            description: null,
            status: 'in_progress',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: textContent(TEXT_PHISHING),
          },
          {
            id: 'les-is4',
            title: 'Incident Reporting',
            content_type: 'youtube',
            is_required: true,
            duration_estimate_minutes: 6,
            description: null,
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: youtubeContent('BXL0IjLU8Vw'),
          },
        ],
      },
    ],
  },

  // --- Recently enrolled, not started (Recently Enrolled collection) ----------
  {
    id: 'enr-onboard',
    status: 'active',
    enrolled_at: daysAgo(2),
    started_at: null,
    due_date: daysFromNow(60),
    last_accessed_at: null,
    completed_at: null,
    course: {
      id: 'crs-onboard',
      title: 'Workplace Ethics & Code of Conduct',
      slug: 'workplace-ethics',
      short_description: 'The values and standards that guide how we work together.',
      full_description_html:
        '<p>A short onboarding course covering our Code of Conduct, ethical decision-making, and how to raise concerns.</p>',
      cover_image_url: 'https://picsum.photos/seed/ethics-cover/1200/675',
      duration_estimate_minutes: null, // LF34: a course with no time estimate
      drip_mode: 'free',
      completion_rule: 'all_required',
      certificate_trigger: 'on_completion',
      validity_period_days: null,
      category: { id: 'cat-compliance', name: 'Compliance' },
    },
    modules: [
      {
        id: 'mod-ob1',
        title: 'Getting Started',
        description: null,
        lessons: [
          {
            id: 'les-ob1',
            title: 'Welcome & Overview',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 5,
            description: null,
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: videoContent('c3d4e5f6-1111-4a2b-8c3d-000000000201', 333002, 300, 71),
          },
          {
            id: 'les-ob2',
            title: 'Our Code of Conduct',
            content_type: 'text',
            is_required: true,
            duration_estimate_minutes: 9,
            description: null,
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: textContent(TEXT_CODE_OF_CONDUCT),
          },
          {
            id: 'les-ob3',
            title: 'Ethics Handbook',
            content_type: 'pdf',
            is_required: true,
            duration_estimate_minutes: 12,
            description: null,
            status: 'not_started',
            completion_method: null,
            completed_at: null,
            best_score_percent: null,
            content: pdfContent('ethics-handbook', 14),
          },
        ],
      },
    ],
  },

  // --- Completed course (Completed collection + completion-summary) -----------
  {
    id: 'enr-cyber',
    status: 'completed',
    enrolled_at: daysAgo(60),
    started_at: daysAgo(58),
    due_date: daysAgo(10),
    last_accessed_at: daysAgo(5),
    completed_at: daysAgo(5),
    finalQuizStats: {
      quiz_title: 'Cybersecurity Essentials Quiz',
      best_score_percent: 90,
      attempt_count: 2,
      passed_at: daysAgo(5),
    },
    course: {
      id: 'crs-cyber',
      title: 'Cybersecurity Essentials',
      slug: 'cybersecurity-essentials',
      short_description: 'Foundational cyber hygiene for a safer digital workplace.',
      full_description_html:
        '<p>The essentials of staying safe online at work: cyber hygiene, safe browsing, and a short assessment to confirm your understanding.</p>',
      cover_image_url: 'https://picsum.photos/seed/cyber-cover/1200/675',
      duration_estimate_minutes: 28,
      drip_mode: 'free',
      completion_rule: 'all_required',
      certificate_trigger: 'on_quiz_pass',
      validity_period_days: 365,
      category: { id: 'cat-security', name: 'Security' },
    },
    modules: [
      {
        id: 'mod-cy1',
        title: 'Fundamentals',
        description: null,
        lessons: [
          {
            id: 'les-cy1',
            title: 'Cyber Hygiene',
            content_type: 'video',
            is_required: true,
            duration_estimate_minutes: 8,
            description: null,
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(12),
            best_score_percent: null,
            content: videoContent('d4e5f6a7-1111-4a2b-8c3d-000000000301', 444003, 480, 81),
          },
          {
            id: 'les-cy2',
            title: 'Safe Browsing',
            content_type: 'pdf',
            is_required: true,
            duration_estimate_minutes: 6,
            description: null,
            status: 'completed',
            completion_method: 'engagement',
            completed_at: daysAgo(9),
            best_score_percent: null,
            content: pdfContent('safe-browsing', 9),
          },
          {
            id: 'les-cy3',
            title: 'Cybersecurity Quiz',
            content_type: 'quiz',
            is_required: true,
            duration_estimate_minutes: 10,
            description: null,
            status: 'completed',
            completion_method: 'quiz_pass',
            completed_at: daysAgo(5),
            best_score_percent: 90,
            quizId: 'quiz-cyber',
          },
        ],
      },
    ],
  },
];

// -----------------------------------------------------------------------------
// QUIZ BANKS (with hidden is_correct keys + explanations). Options never expose
// is_correct on the wire; the grader reads these server-side.
// -----------------------------------------------------------------------------
interface BankOption {
  id: string;
  option_text: string;
  is_correct: boolean;
}
interface BankQuestion {
  id: string;
  question_text: string;
  question_type: QuestionType;
  points: number;
  options: BankOption[];
  explanation: string;
}
interface QuizBank {
  id: string;
  title: string;
  instructions: string | null;
  pass_mark_percent: number;
  max_attempts: number | null;
  cooldown_hours: number;
  time_limit_minutes: number | null;
  questions_per_screen: number;
  /** Live parity: when false the grader withholds is_correct/correct_option_ids
   *  from results (matching a quiz that hides correct answers), so the UI must
   *  derive right/wrong from points_earned/points_possible. Defaults to reveal. */
  show_correct_answers?: boolean;
  questions: BankQuestion[];
}

const tf = (correct: 'true' | 'false'): BankOption[] => [
  { id: 'o1', option_text: 'True', is_correct: correct === 'true' },
  { id: 'o2', option_text: 'False', is_correct: correct === 'false' },
];

const QUIZ_BANKS: Record<string, QuizBank> = {
  'quiz-dpdpa': {
    id: 'quiz-dpdpa',
    title: 'DPDPA Fundamentals Quiz',
    instructions:
      'Ten questions covering the essentials of the DPDPA. You need 70% to pass, and you have three attempts and a 15-minute time limit.',
    pass_mark_percent: 70,
    max_attempts: 3,
    cooldown_hours: 1,
    time_limit_minutes: 15,
    questions_per_screen: 1,
    // Matches the live "hide correct answers" contract: the grader withholds
    // is_correct so the result UI must derive right/wrong from points.
    show_correct_answers: false,
    questions: [
      {
        id: 'qd-1',
        question_text: 'What does "DPDPA" stand for?',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qd-1-o1', option_text: 'Digital Personal Data Protection Act', is_correct: true },
          { id: 'qd-1-o2', option_text: 'Data Privacy & Digital Protection Act', is_correct: false },
          { id: 'qd-1-o3', option_text: 'Digital Privacy Data Protection Agreement', is_correct: false },
          { id: 'qd-1-o4', option_text: 'Data Protection & Digital Privacy Act', is_correct: false },
        ],
        explanation: 'DPDPA is the Digital Personal Data Protection Act, 2023.',
      },
      {
        id: 'qd-2',
        question_text: 'The DPDPA 2023 applies to the processing of personal data in digital form.',
        question_type: 'true_false',
        points: 1,
        options: tf('true'),
        explanation:
          'The Act governs digital personal data — data collected digitally, or collected on paper and later digitised.',
      },
      {
        id: 'qd-3',
        question_text: 'Which of the following are rights of a Data Principal under the DPDPA? (Select all that apply.)',
        question_type: 'multiple_choice',
        points: 1,
        options: [
          { id: 'qd-3-o1', option_text: 'The right to access information about processing', is_correct: true },
          { id: 'qd-3-o2', option_text: 'The right to correction and erasure', is_correct: true },
          { id: 'qd-3-o3', option_text: 'The right to grievance redressal', is_correct: true },
          { id: 'qd-3-o4', option_text: 'The right to unlimited monetary compensation', is_correct: false },
        ],
        explanation:
          'Access, correction/erasure, and grievance redressal are Data Principal rights. The Act does not grant a right to unlimited compensation.',
      },
      {
        id: 'qd-4',
        question_text: 'Who is a "Data Fiduciary" under the DPDPA?',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qd-4-o1', option_text: 'The individual whose personal data is processed', is_correct: false },
          {
            id: 'qd-4-o2',
            option_text: 'The entity that determines the purpose and means of processing personal data',
            is_correct: true,
          },
          { id: 'qd-4-o3', option_text: 'The government regulator for data protection', is_correct: false },
          { id: 'qd-4-o4', option_text: 'An independent third-party auditor', is_correct: false },
        ],
        explanation:
          'A Data Fiduciary decides the purpose and means of processing. The individual is the Data Principal.',
      },
      {
        id: 'qd-5',
        question_text: 'Consent given under the DPDPA can be withdrawn by the Data Principal at any time.',
        question_type: 'true_false',
        points: 1,
        options: tf('true'),
        explanation: 'The right to withdraw consent as easily as it was given is a core feature of the Act.',
      },
      {
        id: 'qd-6',
        question_text: 'What is the primary role of the Data Protection Board of India?',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qd-6-o1', option_text: 'To draft new data protection legislation', is_correct: false },
          {
            id: 'qd-6-o2',
            option_text: 'To adjudicate and enforce compliance with the DPDPA',
            is_correct: true,
          },
          { id: 'qd-6-o3', option_text: 'To store the personal data of all citizens', is_correct: false },
          { id: 'qd-6-o4', option_text: 'To issue passports and national IDs', is_correct: false },
        ],
        explanation: 'The Board is the enforcement and adjudication body under the Act.',
      },
      {
        id: 'qd-7',
        question_text: 'Which principles must a Data Fiduciary follow when processing personal data? (Select all that apply.)',
        question_type: 'multiple_choice',
        points: 1,
        options: [
          { id: 'qd-7-o1', option_text: 'Purpose limitation', is_correct: true },
          { id: 'qd-7-o2', option_text: 'Data minimisation', is_correct: true },
          { id: 'qd-7-o3', option_text: 'Storage limitation', is_correct: true },
          { id: 'qd-7-o4', option_text: 'Indefinite retention of all data', is_correct: false },
        ],
        explanation:
          'Purpose limitation, data minimisation, and storage limitation are core principles. Indefinite retention violates storage limitation.',
      },
      {
        id: 'qd-8',
        question_text: 'A "Significant Data Fiduciary" is subject to additional obligations, such as appointing a:',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qd-8-o1', option_text: 'Data Protection Officer', is_correct: true },
          { id: 'qd-8-o2', option_text: 'Company Secretary', is_correct: false },
          { id: 'qd-8-o3', option_text: 'Chief Financial Officer', is_correct: false },
          { id: 'qd-8-o4', option_text: 'Brand Ambassador', is_correct: false },
        ],
        explanation:
          'Significant Data Fiduciaries must appoint a Data Protection Officer and conduct additional assessments.',
      },
      {
        id: 'qd-9',
        question_text:
          'Personal data of children may be processed for targeted advertising without any restrictions.',
        question_type: 'true_false',
        points: 1,
        options: tf('false'),
        explanation:
          'The Act specifically restricts tracking, behavioural monitoring, and targeted advertising directed at children.',
      },
      {
        id: 'qd-10',
        question_text: 'What must a Data Fiduciary do in the event of a personal data breach?',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qd-10-o1', option_text: 'Ignore it if it seems minor', is_correct: false },
          {
            id: 'qd-10-o2',
            option_text: 'Notify the Data Protection Board and the affected Data Principals',
            is_correct: true,
          },
          { id: 'qd-10-o3', option_text: 'Delete all server logs immediately', is_correct: false },
          { id: 'qd-10-o4', option_text: 'Wait for an annual audit to report it', is_correct: false },
        ],
        explanation:
          'A breach must be notified to both the Data Protection Board and the affected Data Principals.',
      },
    ],
  },
  'quiz-cyber': {
    id: 'quiz-cyber',
    title: 'Cybersecurity Essentials Quiz',
    instructions: 'A short check of your cybersecurity fundamentals. Pass mark 70%.',
    pass_mark_percent: 70,
    max_attempts: 3,
    cooldown_hours: 1,
    time_limit_minutes: 10,
    questions_per_screen: 1,
    questions: [
      {
        id: 'qc-1',
        question_text: 'What is the best defence against phishing?',
        question_type: 'single_choice',
        points: 1,
        options: [
          { id: 'qc-1-o1', option_text: 'Verifying unexpected requests through a second channel', is_correct: true },
          { id: 'qc-1-o2', option_text: 'Clicking links quickly to check them', is_correct: false },
          { id: 'qc-1-o3', option_text: 'Disabling your antivirus', is_correct: false },
        ],
        explanation: 'Independent verification defeats most social-engineering attempts.',
      },
      {
        id: 'qc-2',
        question_text: 'Reusing the same password across multiple sites is a good security practice.',
        question_type: 'true_false',
        points: 1,
        options: tf('false'),
        explanation: 'Password reuse means one breach can compromise many accounts. Use a password manager.',
      },
      {
        id: 'qc-3',
        question_text: 'Which of these strengthen account security? (Select all that apply.)',
        question_type: 'multiple_choice',
        points: 1,
        options: [
          { id: 'qc-3-o1', option_text: 'Multi-factor authentication', is_correct: true },
          { id: 'qc-3-o2', option_text: 'Long, unique passphrases', is_correct: true },
          { id: 'qc-3-o3', option_text: 'Sharing credentials with teammates', is_correct: false },
        ],
        explanation: 'MFA and unique passphrases help; sharing credentials undermines accountability.',
      },
    ],
  },
};

// -----------------------------------------------------------------------------
// MUTABLE quiz-attempt state.
// -----------------------------------------------------------------------------
interface StoredAttempt {
  id: string;
  quiz_id: string;
  enrolment_id: string;
  lesson_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'timed_out';
  started_at: string;
  time_limit_expires_at: string | null;
  question_ids: string[]; // snapshotted ordering
  answers: Record<string, string[]>; // questionId -> selected option ids
  flagged_question_ids: string[];
  // Populated on submit:
  submitted_at: string | null;
  score_percent: number | null;
  earned_points: number | null;
  passed: boolean | null;
  time_spent_seconds: number | null;
}
const ATTEMPTS: StoredAttempt[] = [];
let ATTEMPT_SEQ = 0;

// -----------------------------------------------------------------------------
// NOTIFICATIONS (mutable read state).
// -----------------------------------------------------------------------------
const NOTIFICATIONS: Notification[] = [
  {
    id: 'ntf-1',
    event_key: 'overdue',
    title: 'Course overdue',
    body: '"Information Security Awareness" is past its due date. Resume it to stay compliant.',
    icon: 'alert-triangle',
    priority: 'high',
    action_url: '/courses/enr-infosec',
    action_label: 'Resume course',
    metadata: { enrolment_id: 'enr-infosec', course_id: 'crs-infosec' },
    is_read: false,
    read_at: null,
    created_at: daysAgo(1),
  },
  {
    id: 'ntf-2',
    event_key: 'due_in_2_days',
    title: 'Due soon',
    body: '"Data Privacy & DPDPA Fundamentals" is due in a few days. Keep up the momentum!',
    icon: 'calendar-clock',
    priority: 'normal',
    action_url: '/courses/enr-dpdpa',
    action_label: 'Continue learning',
    metadata: { enrolment_id: 'enr-dpdpa', course_id: 'crs-dpdpa' },
    is_read: false,
    read_at: null,
    created_at: daysAgo(2),
  },
  {
    id: 'ntf-3',
    event_key: 'enrolment_created',
    title: 'New course assigned',
    body: 'You’ve been enrolled in "Workplace Ethics & Code of Conduct".',
    icon: 'book-plus',
    priority: 'low',
    action_url: '/courses/enr-onboard',
    action_label: 'Start course',
    metadata: { enrolment_id: 'enr-onboard', course_id: 'crs-onboard' },
    is_read: false,
    read_at: null,
    created_at: daysAgo(2),
  },
  {
    id: 'ntf-4',
    event_key: 'quiz_passed',
    title: 'Quiz passed',
    body: 'Nice work — you passed the Cybersecurity Essentials Quiz with 90%.',
    icon: 'award',
    priority: 'normal',
    action_url: '/courses/enr-cyber',
    action_label: 'View course',
    metadata: { enrolment_id: 'enr-cyber', quiz_id: 'quiz-cyber', score: '90' },
    is_read: true,
    read_at: daysAgo(5),
    created_at: daysAgo(5),
  },
  {
    id: 'ntf-5',
    event_key: 'course_completed',
    title: 'Course completed',
    body: 'Congratulations on completing "Cybersecurity Essentials"!',
    icon: 'party-popper',
    priority: 'normal',
    action_url: '/courses/enr-cyber',
    action_label: 'Review course',
    metadata: { enrolment_id: 'enr-cyber', course_id: 'crs-cyber' },
    is_read: true,
    read_at: daysAgo(5),
    created_at: daysAgo(5),
  },
];

// -----------------------------------------------------------------------------
// Loosely-stored position saves (accepted + ignored; kept for realism/debug).
// -----------------------------------------------------------------------------
const POSITIONS: Record<string, unknown> = {};

// =============================================================================
// Derived-state helpers (computed at request time from mutable statuses).
// =============================================================================
interface FlatEntry {
  lesson: FxLesson;
  module: FxModule;
  modulePosition: number;
  lessonPosition: number;
}
function flatten(enr: FxEnrolment): FlatEntry[] {
  const out: FlatEntry[] = [];
  enr.modules.forEach((module, mi) => {
    module.lessons.forEach((lesson, li) => {
      out.push({ lesson, module, modulePosition: mi + 1, lessonPosition: li + 1 });
    });
  });
  return out;
}
function findEnrolment(id: string): FxEnrolment | undefined {
  return ENROLMENTS.find((e) => e.id === id);
}
function findLesson(enr: FxEnrolment, lessonId: string): FlatEntry | undefined {
  return flatten(enr).find((f) => f.lesson.id === lessonId);
}
function findLessonByQuiz(quizId: string): { enr: FxEnrolment; lesson: FxLesson } | undefined {
  for (const enr of ENROLMENTS) {
    for (const f of flatten(enr)) {
      if (f.lesson.quizId === quizId) return { enr, lesson: f.lesson };
    }
  }
  return undefined;
}

function requiredLessons(enr: FxEnrolment): FxLesson[] {
  return flatten(enr)
    .map((f) => f.lesson)
    .filter((l) => l.is_required);
}
function completedRequiredCount(enr: FxEnrolment): number {
  return requiredLessons(enr).filter((l) => l.status === 'completed').length;
}
function totalRequired(enr: FxEnrolment): number {
  return requiredLessons(enr).length;
}
function progressPercent(enr: FxEnrolment): number {
  const total = totalRequired(enr);
  if (total === 0) return 0;
  return Math.round((completedRequiredCount(enr) / total) * 100);
}
function allRequiredComplete(enr: FxEnrolment): boolean {
  const total = totalRequired(enr);
  return total > 0 && completedRequiredCount(enr) === total;
}

function moduleRequired(module: FxModule): FxLesson[] {
  return module.lessons.filter((l) => l.is_required);
}
function moduleCompletedCount(module: FxModule): number {
  return moduleRequired(module).filter((l) => l.status === 'completed').length;
}
function moduleStatus(module: FxModule): LessonStatus {
  const req = moduleRequired(module);
  const done = moduleCompletedCount(module);
  if (req.length > 0 && done === req.length) return 'completed';
  if (done > 0 || module.lessons.some((l) => l.status === 'in_progress')) return 'in_progress';
  return 'not_started';
}
function moduleCompletedAt(module: FxModule): string | null {
  if (moduleStatus(module) !== 'completed') return null;
  const times = moduleRequired(module)
    .map((l) => l.completed_at)
    .filter((t): t is string => t !== null);
  if (times.length === 0) return null;
  return times.reduce((a, b) => (a > b ? a : b));
}

function isLessonLocked(enr: FxEnrolment, lessonId: string): boolean {
  if (enr.lockedLessonId !== lessonId) return false;
  const blockerId = enr.blockingLessonId;
  if (!blockerId) return false;
  const blocker = findLesson(enr, blockerId);
  return blocker ? blocker.lesson.status !== 'completed' : false;
}
function currentLessonId(enr: FxEnrolment): string | null {
  for (const f of flatten(enr)) {
    if (f.lesson.status !== 'completed' && !isLessonLocked(enr, f.lesson.id)) return f.lesson.id;
  }
  return null;
}
function isOverdue(enr: FxEnrolment): boolean {
  if (enr.status !== 'active' || !enr.due_date) return false;
  return new Date(enr.due_date).getTime() < Date.now();
}
function daysUntilDue(dueDate: string): number {
  return Math.ceil((new Date(dueDate).getTime() - Date.now()) / DAY_MS);
}

function toCourseCompact(enr: FxEnrolment): CourseCompact {
  const lessonCount = flatten(enr).length;
  return {
    id: enr.course.id,
    title: enr.course.title,
    slug: enr.course.slug,
    cover_image_url: enr.course.cover_image_url,
    thumbnail_url: enr.course.thumbnail_url ?? null,
    duration_estimate_minutes: enr.course.duration_estimate_minutes,
    lesson_count: lessonCount,
  };
}

// =============================================================================
// §1 Library + home
// =============================================================================
function clampLimit(params: URLSearchParams, key: string): number {
  const raw = params.get(key);
  const n = raw ? Number(raw) : 5;
  if (!Number.isFinite(n) || n <= 0) return 5;
  return Math.min(10, Math.trunc(n));
}

export function buildHome(params: URLSearchParams): LearnerResult {
  const continueItems = ENROLMENTS.filter(
    (e) => e.status === 'active' && e.started_at !== null && progressPercent(e) > 0 && !allRequiredComplete(e),
  )
    .sort((a, b) => (b.last_accessed_at ?? '').localeCompare(a.last_accessed_at ?? ''))
    .slice(0, clampLimit(params, 'continue_limit'))
    .map((e) => {
      const curId = currentLessonId(e);
      const cur = curId ? findLesson(e, curId) : undefined;
      return {
        enrolment_id: e.id,
        course: toCourseCompact(e),
        progress_percent: progressPercent(e),
        lessons_completed_count: completedRequiredCount(e),
        total_required_lessons: totalRequired(e),
        current_lesson: {
          id: cur?.lesson.id ?? '',
          title: cur?.lesson.title ?? '',
          content_type: (cur?.lesson.content_type ?? 'text') as ContentType,
          module_title: cur?.module.title ?? '',
        },
        due_date: e.due_date,
        last_accessed_at: e.last_accessed_at ?? nowIso(),
      };
    });

  const dueSoon = ENROLMENTS.filter(
    (e) => e.status === 'active' && e.due_date !== null && daysUntilDue(e.due_date) <= 30,
  )
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
    .slice(0, clampLimit(params, 'due_soon_limit'))
    .map((e) => ({
      enrolment_id: e.id,
      course: toCourseCompact(e),
      progress_percent: progressPercent(e),
      due_date: e.due_date as string,
      days_until_due: daysUntilDue(e.due_date as string),
      is_overdue: isOverdue(e),
    }));

  const notStartedAll = ENROLMENTS.filter((e) => e.status === 'active' && e.started_at === null)
    .sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at))
    .slice(0, clampLimit(params, 'recently_enrolled_limit'));
  const recentlyEnrolled = notStartedAll.map((e) => ({ enrolment_id: e.id, course: toCourseCompact(e), enrolled_at: e.enrolled_at }));
  // LF49: same courses with their due date, like the real API.
  const notStarted = notStartedAll.map((e) => ({
    enrolment_id: e.id, course: toCourseCompact(e), enrolled_at: e.enrolled_at, due_date: (e.due_date as string | null) ?? null,
  }));

  const completed = ENROLMENTS.filter((e) => e.status === 'completed')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
    .slice(0, clampLimit(params, 'completed_limit'))
    .map((e) => ({
      enrolment_id: e.id,
      course: toCourseCompact(e),
      completed_at: e.completed_at ?? nowIso(),
      certificate_available: false,
    }));

  const body: LearnerHomeResponse = {
    continue_learning: continueItems,
    due_soon: dueSoon,
    recently_enrolled: recentlyEnrolled,
    not_started: notStarted,
    completed,
    time_spent_seconds: 12_000, // LF21: 3h 20m of tracked lesson time
    // LF49 review (user 2026-11-14): like the real API. 8 Monday weeks ending this week; 3-week run.
    weekly_lessons: [0, 2, 0, 1, 0, 3, 4, 2].map((lessons, i) => {
      const d = new Date();
      const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - (7 - i) * 7));
      return { week_start: monday.toISOString().slice(0, 10), lessons };
    }),
    quiz_results: {
      recent: [
        { quiz_title: 'Phishing check', course_title: 'Information Security Essentials', score_percent: 85, passed: true,
          submitted_at: new Date(Date.now() - 2 * 3_600_000).toISOString(), enrolment_id: 'enr-infosec', lesson_id: null },
        { quiz_title: 'Consent basics', course_title: 'Data Privacy & DPDPA Fundamentals', score_percent: 55, passed: false,
          submitted_at: new Date(Date.now() - 26 * 3_600_000).toISOString(), enrolment_id: 'enr-dpdpa', lesson_id: null },
      ],
      average_best_percent: 78,
      quizzes_taken: 3,
    },
    progress: {
      lessons_done: ENROLMENTS.filter((e) => e.status === 'active').reduce((a, e) => a + Math.round((progressPercent(e) / 100) * 10), 0),
      lessons_total: ENROLMENTS.filter((e) => e.status === 'active').length * 10,
      active_courses: ENROLMENTS.filter((e) => e.status === 'active').length,
    },
    course_progress: ENROLMENTS.filter((e) => e.status === 'active')
      .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
      .slice(0, 6)
      .map((e) => ({
        enrolment_id: e.id, title: toCourseCompact(e).title, progress_percent: progressPercent(e),
        due_date: (e.due_date as string | null) ?? null, is_overdue: isOverdue(e),
      })),
  };
  return ok(body);
}

export function buildMyCourses(params: URLSearchParams): LearnerResult {
  const statusFilter = params.getAll('status');
  const isOverdueParam = params.get('is_overdue');
  const search = (params.get('search') ?? '').toLowerCase();
  const sortBy = params.get('sort_by') ?? 'last_accessed_at';
  const sortDir = params.get('sort_dir') ?? 'desc';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = 10;

  let rows = ENROLMENTS.filter((e) => {
    if (statusFilter.length > 0) return statusFilter.includes(e.status);
    return e.status !== 'cancelled'; // default: all except cancelled
  });
  if (isOverdueParam === 'true') rows = rows.filter((e) => isOverdue(e));
  if (isOverdueParam === 'false') rows = rows.filter((e) => !isOverdue(e));
  if (search) rows = rows.filter((e) => e.course.title.toLowerCase().includes(search));

  const dir = sortDir === 'asc' ? 1 : -1;
  rows = rows.slice().sort((a, b) => {
    switch (sortBy) {
      case 'title':
        return dir * a.course.title.localeCompare(b.course.title);
      case 'progress_percent':
        return dir * (progressPercent(a) - progressPercent(b));
      case 'enrolled_at':
        return dir * a.enrolled_at.localeCompare(b.enrolled_at);
      case 'due_date':
        return dir * (a.due_date ?? '').localeCompare(b.due_date ?? '');
      case 'last_accessed_at':
      default:
        return dir * (a.last_accessed_at ?? '').localeCompare(b.last_accessed_at ?? '');
    }
  });

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  const data = pageRows.map((e) => ({
    enrolment_id: e.id,
    course: {
      ...toCourseCompact(e),
      short_description: e.course.short_description,
      category: e.course.category,
    },
    status: e.status,
    progress_percent: progressPercent(e),
    lessons_completed_count: completedRequiredCount(e),
    total_required_lessons: totalRequired(e),
    due_date: e.due_date,
    is_overdue: isOverdue(e),
    enrolled_at: e.enrolled_at,
    started_at: e.started_at,
    completed_at: e.completed_at,
    last_accessed_at: e.last_accessed_at,
  }));

  const pagination: Pagination = { page, page_size: pageSize, total, total_pages: totalPages };
  const body: MyCoursesResponse = { data, pagination };
  return ok(body);
}

// =============================================================================
// §2 Course shell + lesson fetch
// =============================================================================
export function buildCourseDetail(enrolmentId: string): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');

  const modules: ModuleNode[] = enr.modules.map((module, mi) => {
    const lessons: LessonNode[] = module.lessons.map((lesson, li) => {
      const locked = isLessonLocked(enr, lesson.id);
      return {
        id: lesson.id,
        title: lesson.title,
        content_type: lesson.content_type,
        is_required: lesson.is_required,
        position: li + 1,
        duration_estimate_minutes: lesson.duration_estimate_minutes,
        media_duration_seconds:
          lesson.content && ('video' in lesson.content || 'audio' in lesson.content) ? durationSecondsOf(lesson.content) || null : null,
        description: lesson.description,
        status: lesson.status,
        completion_method: lesson.completion_method,
        completed_at: lesson.completed_at,
        best_score_percent: lesson.best_score_percent,
        locked,
        lock_reason: locked ? 'prev_lesson_incomplete' : null,
        unlock_at: null,
      };
    });
    return {
      id: module.id,
      title: module.title,
      position: mi + 1,
      description: module.description,
      status: moduleStatus(module),
      lessons_completed: moduleCompletedCount(module),
      total_required_lessons: moduleRequired(module).length,
      completed_at: moduleCompletedAt(module),
      lessons,
    };
  });

  const body: CourseDetailResponse = {
    enrolment: {
      id: enr.id,
      status: enr.status,
      enrolled_at: enr.enrolled_at,
      started_at: enr.started_at,
      due_date: enr.due_date,
      is_overdue: isOverdue(enr),
      progress_percent: progressPercent(enr),
      current_lesson_id: currentLessonId(enr),
    },
    course: {
      id: enr.course.id,
      title: enr.course.title,
      slug: enr.course.slug,
      short_description: enr.course.short_description,
      full_description_html: enr.course.full_description_html,
      cover_image_url: enr.course.cover_image_url,
      thumbnail_url: enr.course.thumbnail_url ?? null,
      duration_estimate_minutes: enr.course.duration_estimate_minutes,
      drip_mode: enr.course.drip_mode,
      completion_rule: enr.course.completion_rule,
      certificate_trigger: enr.course.certificate_trigger,
      validity_period_days: enr.course.validity_period_days,
      category: enr.course.category,
    },
    modules,
  };
  return ok(body);
}

function durationSecondsOf(content: ContentPayload | undefined): number {
  if (content && 'video' in content) return content.video.duration_seconds ?? 0;
  if (content && 'audio' in content) return content.audio.duration_seconds;
  return 0;
}
function pageCountOf(content: ContentPayload | undefined): number {
  return content && 'pdf' in content ? content.pdf.page_count : 0;
}
function imageCountOf(content: ContentPayload | undefined): number {
  return content && 'gallery' in content ? content.gallery.images.length : 0;
}

function buildProgress(lesson: FxLesson): ProgressPayload {
  const touched = lesson.status !== 'not_started';
  const base: ProgressBase = {
    status: lesson.status,
    time_spent_seconds:
      lesson.status === 'completed' ? 240 : lesson.status === 'in_progress' ? 95 : 0,
    first_accessed_at: touched ? daysAgo(3) : nowIso(),
    last_accessed_at: touched ? daysAgo(1) : nowIso(),
  };
  const frac = lesson.status === 'completed' ? 1 : lesson.status === 'in_progress' ? 0.45 : 0;
  switch (lesson.content_type) {
    case 'video':
    case 'audio': {
      const dur = durationSecondsOf(lesson.content);
      const sec = Math.round(dur * frac);
      return { ...base, position_seconds: sec, max_seen_seconds: sec };
    }
    case 'pdf': {
      const pages = pageCountOf(lesson.content);
      const page =
        lesson.status === 'completed' ? pages : lesson.status === 'in_progress' ? Math.max(1, Math.round(pages * 0.4)) : 1;
      return { ...base, last_page: page, max_page_reached: page };
    }
    case 'text':
      return { ...base, scrolled_to_bottom: lesson.status === 'completed' };
    case 'gallery': {
      const total = imageCountOf(lesson.content);
      const seen =
        lesson.status === 'completed' ? total : lesson.status === 'in_progress' ? Math.round(total * 0.5) : 0;
      // OP180: the server sends the images opened (places, the first always included).
      return { ...base, position: seen > 0 ? seen - 1 : 0, max_seen: seen, seen: Array.from({ length: Math.max(1, seen) }, (_, i) => i) };
    }
    case 'youtube': {
      const pct = lesson.status === 'completed' ? 100 : lesson.status === 'in_progress' ? 45 : 0;
      return { ...base, max_percent: pct, max_seen_seconds: 0 }; // OP182: mock lessons have no admin length
    }
    case 'external_link': {
      const done = lesson.status === 'completed';
      return {
        ...base,
        external_link_visited: done,
        link_opened_at: done ? daysAgo(1) : null,
        link_confirmed: done,
      };
    }
    case 'quiz':
    default:
      return base;
  }
}

export function buildLesson(enrolmentId: string, lessonId: string): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');
  const entry = findLesson(enr, lessonId);
  if (!entry) return err(404, 'not_found', 'This lesson isn’t available.');
  const { lesson, module, modulePosition, lessonPosition } = entry;

  const lessonMeta = {
    id: lesson.id,
    title: lesson.title,
    content_type: lesson.content_type,
    is_required: lesson.is_required,
    position: lessonPosition,
    duration_estimate_minutes: lesson.duration_estimate_minutes,
    description: lesson.description,
    module: { id: module.id, title: module.title, position: modulePosition },
  };

  // Locked case → prerequisite checklist.
  if (isLessonLocked(enr, lessonId)) {
    const blockerId = enr.blockingLessonId as string;
    const blockerEntry = findLesson(enr, blockerId);
    // Prerequisites = required lessons in this module up to and including the blocker.
    const prereqSource: FxLesson[] = [];
    let reachedBlocker = false;
    module.lessons.forEach((l, li) => {
      if (reachedBlocker) return;
      if (l.is_required) {
        prereqSource.push(l);
        // store its position via closure below
      }
      void li;
      if (l.id === blockerId) reachedBlocker = true;
    });
    const prerequisites = prereqSource.map((l) => {
      const pos = module.lessons.findIndex((x) => x.id === l.id) + 1;
      return {
        id: l.id,
        title: l.title,
        content_type: l.content_type,
        duration_estimate_minutes: l.duration_estimate_minutes,
        position: pos,
        completed: l.status === 'completed',
      };
    });
    const completedCount = prerequisites.filter((p) => p.completed).length;
    const body: LessonFetchResponse = {
      lesson: lessonMeta,
      locked: true,
      lock_reason: 'prev_lesson_incomplete',
      unlock_at: null,
      blocking_lesson: blockerEntry
        ? { id: blockerEntry.lesson.id, title: blockerEntry.lesson.title }
        : null,
      prerequisites,
      prerequisites_progress: { completed: completedCount, total: prerequisites.length },
    };
    return ok(body);
  }

  // Unlocked case.
  const content: ContentPayload = lesson.quizId
    ? { quiz: buildQuizMeta(lesson.quizId, lesson.status === 'completed') }
    : (lesson.content as ContentPayload);

  const flat = flatten(enr);
  const idx = flat.findIndex((f) => f.lesson.id === lessonId);
  const previous_lesson_id = idx > 0 ? flat[idx - 1].lesson.id : null;
  const next_lesson_id = idx < flat.length - 1 ? flat[idx + 1].lesson.id : null;

  const body: LessonFetchResponse = {
    lesson: lessonMeta,
    content,
    progress: buildProgress(lesson),
    navigation: { previous_lesson_id, next_lesson_id },
    locked: false,
  };
  return ok(body);
}

// =============================================================================
// §3 Progress mutations
// =============================================================================
export function markLessonComplete(
  enrolmentId: string,
  lessonId: string,
  body: unknown,
): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');
  if (enr.status === 'cancelled' || enr.status === 'expired') {
    return err(409, 'enrolment_not_active', 'This course is no longer accessible.');
  }
  const entry = findLesson(enr, lessonId);
  if (!entry) return err(404, 'not_found', 'This lesson isn’t available.');
  const { lesson, module } = entry;

  if (lesson.content_type === 'quiz') {
    return err(422, 'quiz_completion_via_attempt_only', 'Quiz lessons complete via a passing attempt.');
  }
  if (isLessonLocked(enr, lessonId)) {
    return err(409, 'lesson_locked', 'This lesson is locked.');
  }

  const raw = (body ?? {}) as { method?: unknown };
  const method: 'engagement' | 'override' = raw.method === 'override' ? 'override' : 'engagement';
  const completedAt = nowIso();

  lesson.status = 'completed';
  lesson.completion_method = method;
  lesson.completed_at = completedAt;
  if (enr.started_at === null) enr.started_at = completedAt;
  enr.last_accessed_at = completedAt;

  const courseCompleted = allRequiredComplete(enr);
  if (courseCompleted) {
    enr.status = 'completed';
    enr.completed_at = enr.completed_at ?? completedAt;
  }

  const response: CompleteResponse = {
    lesson_progress: {
      lesson_id: lesson.id,
      status: 'completed',
      completion_method: method,
      completed_at: completedAt,
    },
    module_progress: {
      module_id: module.id,
      lessons_completed: moduleCompletedCount(module),
      total_required_lessons: moduleRequired(module).length,
      status: moduleStatus(module),
    },
    enrolment: {
      id: enr.id,
      progress_percent: progressPercent(enr),
      lessons_completed_count: completedRequiredCount(enr),
      status: enr.status === 'completed' ? 'completed' : 'active',
    },
    course_completed: courseCompleted,
    next_lesson_id: courseCompleted ? null : currentLessonId(enr),
  };
  if (courseCompleted) {
    response.completed_at = enr.completed_at ?? completedAt;
    response.certificate_will_be_available = enr.course.certificate_trigger !== 'none';
  }
  return ok(response);
}

export function savePosition(enrolmentId: string, lessonId: string, body: unknown): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');
  const entry = findLesson(enr, lessonId);
  if (!entry) return err(404, 'not_found', 'This lesson isn’t available.');
  // Store loosely; position tracking does not drive lesson status in the mock.
  POSITIONS[`${enrolmentId}:${lessonId}`] = body;
  return ok({}); // OP200: the live API answers {} (or what it counted, for video and audio)
}

// =============================================================================
// §4 Quiz runtime
// =============================================================================
function attemptsForQuiz(quizId: string): StoredAttempt[] {
  return ATTEMPTS.filter((a) => a.quiz_id === quizId);
}
function lastGradedAttempt(quizId: string): StoredAttempt | undefined {
  const graded = attemptsForQuiz(quizId).filter((a) => a.status !== 'in_progress');
  return graded.length ? graded[graded.length - 1] : undefined;
}

function buildQuizMeta(quizId: string, completedFallback: boolean): QuizMeta {
  const bank = QUIZ_BANKS[quizId];
  const used = attemptsForQuiz(quizId).length;
  const last = lastGradedAttempt(quizId);
  const lastPassed = last ? last.passed === true : completedFallback;
  if (!bank) {
    return {
      id: quizId,
      title: 'Quiz',
      instructions: null,
      pass_mark_percent: 70,
      max_attempts: null,
      cooldown_hours: 0,
      time_limit_minutes: null,
      questions_per_screen: 1,
      attempts_used: used,
      last_attempt_passed: lastPassed,
    };
  }
  return {
    id: bank.id,
    title: bank.title,
    instructions: bank.instructions,
    pass_mark_percent: bank.pass_mark_percent,
    max_attempts: bank.max_attempts,
    cooldown_hours: bank.cooldown_hours,
    time_limit_minutes: bank.time_limit_minutes,
    questions_per_screen: bank.questions_per_screen,
    attempts_used: used,
    last_attempt_passed: lastPassed,
  };
}

function bankTotals(bank: QuizBank): { totalPoints: number; totalQuestions: number } {
  return {
    totalPoints: bank.questions.reduce((s, q) => s + q.points, 0),
    totalQuestions: bank.questions.length,
  };
}
function toAttemptCore(att: StoredAttempt, bank: QuizBank): AttemptCore {
  const { totalPoints, totalQuestions } = bankTotals(bank);
  return {
    id: att.id,
    quiz_id: att.quiz_id,
    attempt_number: att.attempt_number,
    status: att.status,
    started_at: att.started_at,
    total_questions: totalQuestions,
    total_points: totalPoints,
    pass_mark_percent: bank.pass_mark_percent,
    time_limit_minutes: bank.time_limit_minutes,
    time_limit_expires_at: att.time_limit_expires_at,
  };
}
function publicQuestions(bank: QuizBank): QuestionForAttempt[] {
  return bank.questions.map((q) => ({
    id: q.id,
    question_text: q.question_text,
    question_type: q.question_type,
    points: q.points,
    options: q.options.map((o) => ({ id: o.id, option_text: o.option_text })),
  }));
}

interface GradeOutcome {
  results: AttemptResult[];
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
}
function gradeAttempt(att: StoredAttempt, bank: QuizBank): GradeOutcome {
  const results: AttemptResult[] = [];
  let earned = 0;
  let total = 0;
  for (const q of bank.questions) {
    total += q.points;
    const selected = att.answers[q.id] ?? [];
    const correctIds = q.options.filter((o) => o.is_correct).map((o) => o.id);
    const selectedSet = new Set(selected);
    const correctSet = new Set(correctIds);
    const isCorrect =
      selectedSet.size === correctSet.size && [...correctSet].every((id) => selectedSet.has(id));
    const pointsEarned = isCorrect ? q.points : 0;
    earned += pointsEarned;
    // Live parity: a quiz that hides correct answers has the API withhold
    // is_correct + correct_option_ids (points_earned/points_possible always
    // remain), so the UI must infer right/wrong from points. Default: reveal.
    const reveal = bank.show_correct_answers !== false;
    results.push({
      question_id: q.id,
      question_text: q.question_text,
      question_type: q.question_type,
      selected_option_ids: selected,
      ...(reveal ? { correct_option_ids: correctIds, is_correct: isCorrect } : {}),
      points_earned: pointsEarned,
      points_possible: q.points,
      explanation: q.explanation,
    });
  }
  const scorePercent = total > 0 ? Math.round((earned / total) * 100) : 0;
  return {
    results,
    earnedPoints: earned,
    totalPoints: total,
    scorePercent,
    passed: scorePercent >= bank.pass_mark_percent,
  };
}

export function startAttempt(quizId: string): LearnerResult {
  const bank = QUIZ_BANKS[quizId];
  if (!bank) return err(404, 'not_found', 'This quiz isn’t available.');
  if (bank.questions.length === 0) {
    return err(422, 'quiz_has_no_questions', 'This quiz is being configured. Please try again later.');
  }
  const openAttempt = attemptsForQuiz(quizId).find((a) => a.status === 'in_progress');
  if (openAttempt) {
    // Carry the open attempt id so the runtime can offer Resume (spec §4). The
    // live backend must include the same `details.attempt_id` for live resume.
    return err(409, 'already_in_progress', 'You already have an attempt in progress.', {
      attempt_id: openAttempt.id,
      attempt_number: openAttempt.attempt_number,
    });
  }
  const used = attemptsForQuiz(quizId).length;
  if (bank.max_attempts !== null && used >= bank.max_attempts) {
    return err(409, 'max_attempts_exceeded', 'You have no attempts remaining.');
  }
  const owner = findLessonByQuiz(quizId);
  const startedAt = nowIso();
  const expires =
    bank.time_limit_minutes !== null
      ? new Date(Date.now() + bank.time_limit_minutes * 60_000).toISOString()
      : null;
  const att: StoredAttempt = {
    id: `att-${++ATTEMPT_SEQ}`,
    quiz_id: quizId,
    enrolment_id: owner?.enr.id ?? '',
    lesson_id: owner?.lesson.id ?? '',
    attempt_number: used + 1,
    status: 'in_progress',
    started_at: startedAt,
    time_limit_expires_at: expires,
    question_ids: bank.questions.map((q) => q.id),
    answers: {},
    flagged_question_ids: [],
    submitted_at: null,
    score_percent: null,
    earned_points: null,
    passed: null,
    time_spent_seconds: null,
  };
  ATTEMPTS.push(att);
  const body: AttemptStartResponse = {
    attempt: toAttemptCore(att, bank),
    questions: publicQuestions(bank),
  };
  return ok(body, 201);
}

export function getAttempt(attemptId: string): LearnerResult {
  const att = ATTEMPTS.find((a) => a.id === attemptId);
  if (!att) return err(404, 'not_found', 'This attempt isn’t available.');
  const bank = QUIZ_BANKS[att.quiz_id];
  if (!bank) return err(404, 'not_found', 'This attempt isn’t available.');

  if (att.status === 'in_progress') {
    const questions = bank.questions.map((q) => ({
      id: q.id,
      question_text: q.question_text,
      question_type: q.question_type,
      points: q.points,
      options: q.options.map((o) => ({ id: o.id, option_text: o.option_text })),
      current_answer: { selected_option_ids: att.answers[q.id] ?? [] },
    }));
    const body: AttemptGetResponse = {
      attempt: toAttemptCore(att, bank),
      questions,
      flagged_question_ids: att.flagged_question_ids,
    };
    return ok(body);
  }

  const grade = gradeAttempt(att, bank);
  const core = toAttemptCore(att, bank);
  const body: AttemptGetResponse = {
    attempt: {
      ...core,
      status: att.status === 'timed_out' ? 'timed_out' : 'submitted',
      submitted_at: att.submitted_at ?? nowIso(),
      score_percent: att.score_percent ?? grade.scorePercent,
      passed: att.passed ?? grade.passed,
      earned_points: att.earned_points ?? grade.earnedPoints,
      time_spent_seconds: att.time_spent_seconds ?? 0,
    },
    results: grade.results,
  };
  return ok(body);
}

export function saveAnswers(attemptId: string, body: unknown): LearnerResult {
  const att = ATTEMPTS.find((a) => a.id === attemptId);
  if (!att) return err(404, 'not_found', 'This attempt isn’t available.');
  if (att.status !== 'in_progress') {
    return err(409, 'attempt_not_in_progress', 'This attempt is no longer in progress.');
  }
  const bank = QUIZ_BANKS[att.quiz_id];
  const answers = ((body ?? {}) as { answers?: { question_id: string; selected_option_ids: string[] }[] })
    .answers;
  if (!Array.isArray(answers)) return err(400, 'validation_error', 'Malformed answers payload.');
  for (const a of answers) {
    const q = bank?.questions.find((x) => x.id === a.question_id);
    if (!q) return err(400, 'validation_error', 'Unknown question in answers payload.');
    att.answers[a.question_id] = Array.isArray(a.selected_option_ids) ? a.selected_option_ids : [];
  }
  return noContent();
}

export function toggleFlag(attemptId: string, body: unknown): LearnerResult {
  const att = ATTEMPTS.find((a) => a.id === attemptId);
  if (!att) return err(404, 'not_found', 'This attempt isn’t available.');
  if (att.status !== 'in_progress') {
    return err(409, 'attempt_not_in_progress', 'This attempt is no longer in progress.');
  }
  const bank = QUIZ_BANKS[att.quiz_id];
  const req = (body ?? {}) as { question_id?: string; flagged?: boolean };
  const questionId = req.question_id ?? '';
  if (!bank?.questions.some((q) => q.id === questionId)) {
    return err(400, 'validation_error', 'Unknown question for this attempt.');
  }
  const has = att.flagged_question_ids.includes(questionId);
  if (req.flagged && !has) att.flagged_question_ids.push(questionId);
  if (!req.flagged && has) {
    att.flagged_question_ids = att.flagged_question_ids.filter((id) => id !== questionId);
  }
  return ok({ flagged_question_ids: att.flagged_question_ids });
}

function buildRetryInfo(quizId: string, passed: boolean): RetryInfo {
  const bank = QUIZ_BANKS[quizId];
  const used = attemptsForQuiz(quizId).length;
  const remaining = bank && bank.max_attempts !== null ? Math.max(0, bank.max_attempts - used) : null;
  if (passed) {
    return { can_retry: false, reason: 'passed', retry_at: null, attempts_remaining: remaining };
  }
  if (remaining !== null && remaining <= 0) {
    return { can_retry: false, reason: 'max_attempts_reached', retry_at: null, attempts_remaining: 0 };
  }
  return { can_retry: true, reason: 'eligible', retry_at: null, attempts_remaining: remaining };
}

export function submitAttempt(attemptId: string): LearnerResult {
  const att = ATTEMPTS.find((a) => a.id === attemptId);
  if (!att) return err(404, 'not_found', 'This attempt isn’t available.');
  const bank = QUIZ_BANKS[att.quiz_id];
  if (!bank) return err(404, 'not_found', 'This attempt isn’t available.');

  const grade = gradeAttempt(att, bank);

  if (att.status === 'in_progress') {
    const expired =
      att.time_limit_expires_at !== null &&
      Date.now() > new Date(att.time_limit_expires_at).getTime() + 30_000;
    att.status = expired ? 'timed_out' : 'submitted';
    att.submitted_at = nowIso();
    att.score_percent = grade.scorePercent;
    att.earned_points = grade.earnedPoints;
    att.passed = grade.passed;
    att.time_spent_seconds = Math.max(
      0,
      Math.round((Date.now() - new Date(att.started_at).getTime()) / 1000),
    );

    // Reflect the result on the owning lesson.
    const owner = findLessonByQuiz(att.quiz_id);
    if (owner) {
      const prev = owner.lesson.best_score_percent ?? 0;
      owner.lesson.best_score_percent = Math.max(prev, grade.scorePercent);
      if (grade.passed) {
        owner.lesson.status = 'completed';
        owner.lesson.completion_method = 'quiz_pass';
        owner.lesson.completed_at = att.submitted_at;
        owner.enr.last_accessed_at = att.submitted_at;
        if (owner.enr.started_at === null) owner.enr.started_at = att.submitted_at;
        if (allRequiredComplete(owner.enr)) {
          owner.enr.status = 'completed';
          owner.enr.completed_at = owner.enr.completed_at ?? att.submitted_at;
        }
      }
    }
  }

  const owner = findLessonByQuiz(att.quiz_id);
  const courseCompleted = owner ? owner.enr.status === 'completed' : false;
  const nextLessonId = owner && !courseCompleted ? currentLessonId(owner.enr) : null;

  const body: SubmitResponse = {
    attempt: {
      id: att.id,
      status: att.status === 'timed_out' ? 'timed_out' : 'submitted',
      started_at: att.started_at,
      submitted_at: att.submitted_at ?? nowIso(),
      time_spent_seconds: att.time_spent_seconds ?? 0,
      score_percent: att.score_percent ?? grade.scorePercent,
      passed: att.passed ?? grade.passed,
      earned_points: att.earned_points ?? grade.earnedPoints,
      total_points: grade.totalPoints,
      pass_mark_percent: bank.pass_mark_percent,
    },
    results: grade.results,
    quiz_completion: {
      lesson_completed: att.passed ?? grade.passed,
      course_completed: courseCompleted,
      next_lesson_id: nextLessonId,
    },
    retry_info: buildRetryInfo(att.quiz_id, att.passed ?? grade.passed),
  };
  return ok(body);
}

export function attemptHistory(quizId: string): LearnerResult {
  const bank = QUIZ_BANKS[quizId];
  if (!bank) return err(404, 'not_found', 'This quiz isn’t available.');
  const graded = attemptsForQuiz(quizId)
    .filter((a) => a.status !== 'in_progress')
    .slice()
    .sort((a, b) => a.attempt_number - b.attempt_number);

  // Identify the best attempt (highest score; ties → earliest submitted_at).
  let bestId: string | null = null;
  let bestScore: number | null = null;
  let bestSubmittedAt: string | null = null;
  for (const a of graded) {
    const s = a.score_percent ?? 0;
    if (bestScore === null || s > bestScore || (s === bestScore && (a.submitted_at ?? '') < (bestSubmittedAt ?? ''))) {
      bestScore = s;
      bestId = a.id;
      bestSubmittedAt = a.submitted_at;
    }
  }

  const data = graded.map((a) => ({
    id: a.id,
    attempt_number: a.attempt_number,
    status: (a.status === 'timed_out' ? 'timed_out' : 'submitted') as 'submitted' | 'timed_out' | 'abandoned',
    started_at: a.started_at,
    submitted_at: a.submitted_at,
    time_spent_seconds: a.time_spent_seconds ?? 0,
    score_percent: a.score_percent,
    passed: a.passed,
    is_best: a.id === bestId,
  }));

  const total = graded.length;
  const passedCount = graded.filter((a) => a.passed === true).length;
  const remaining = bank.max_attempts !== null ? Math.max(0, bank.max_attempts - total) : null;
  let canRetake = true;
  let blockedReason: 'passed' | 'max_attempts_reached' | 'cooldown_active' | null = null;
  if (passedCount > 0) {
    canRetake = false;
    blockedReason = 'passed';
  } else if (remaining !== null && remaining <= 0) {
    canRetake = false;
    blockedReason = 'max_attempts_reached';
  }

  const body: AttemptHistoryResponse = {
    data,
    summary: {
      best_score_percent: total > 0 ? bestScore : null,
      best_attempt_id: bestId,
      passed_count: passedCount,
      total_attempts: total,
      attempts_remaining: remaining,
      can_retake: canRetake,
      retake_blocked_reason: blockedReason,
    },
  };
  return ok(body);
}

// =============================================================================
// §5 Course completion + certificate
// =============================================================================
export function completionSummary(enrolmentId: string): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');
  if (enr.status !== 'completed') {
    return err(409, 'not_completed', 'This course is not yet complete.');
  }

  const completedAt = enr.completed_at ?? nowIso();
  const durationDays = Math.max(
    1,
    Math.ceil((new Date(completedAt).getTime() - new Date(enr.enrolled_at).getTime()) / DAY_MS),
  );

  const allLessons = flatten(enr).map((f) => f.lesson);
  const quizLesson = allLessons.find((l) => l.content_type === 'quiz' && l.quizId);
  let finalQuiz: CompletionSummaryResponse['stats']['final_quiz'] = null;
  if (quizLesson && quizLesson.quizId) {
    const graded = attemptsForQuiz(quizLesson.quizId).filter((a) => a.status !== 'in_progress');
    if (graded.length > 0) {
      const best = graded.reduce((a, b) => ((b.score_percent ?? 0) > (a.score_percent ?? 0) ? b : a));
      const passed = graded.find((a) => a.passed === true) ?? best;
      finalQuiz = {
        quiz_id: quizLesson.quizId,
        quiz_title: QUIZ_BANKS[quizLesson.quizId]?.title ?? quizLesson.title,
        best_score_percent: best.score_percent ?? 0,
        attempt_count: graded.length,
        passed_at: passed.submitted_at ?? completedAt,
      };
    } else if (enr.finalQuizStats) {
      finalQuiz = {
        quiz_id: quizLesson.quizId,
        quiz_title: enr.finalQuizStats.quiz_title,
        best_score_percent: enr.finalQuizStats.best_score_percent,
        attempt_count: enr.finalQuizStats.attempt_count,
        passed_at: enr.finalQuizStats.passed_at,
      };
    }
  }

  // M6: completing a course issues an Active certificate (idempotent by course).
  const cert = issueCert(
    enr.course.id,
    enr.course.title,
    completedAt,
    (enr.course as { validity_period_days?: number | null }).validity_period_days ?? null,
  );

  const body: CompletionSummaryResponse = {
    enrolment: {
      id: enr.id,
      course_id: enr.course.id,
      course_title: enr.course.title,
      enrolled_at: enr.enrolled_at,
      completed_at: completedAt,
      duration_days: durationDays,
    },
    stats: {
      lessons_completed: completedRequiredCount(enr),
      total_lessons: allLessons.length,
      final_quiz: finalQuiz,
    },
    certificate: {
      state: 'issued',
      available: true,
      generated_at: cert.issued_at,
      download_url: `/learner/certificates/${cert.cert_id_text}/download`,
      expires_at: cert.expires_at,
    },
  };
  return ok(body);
}

export function certificatePdf(enrolmentId: string): LearnerResult {
  const enr = findEnrolment(enrolmentId);
  if (!enr) return err(404, 'not_found', 'This course isn’t available.');
  if (enr.status !== 'completed') return err(409, 'not_completed', 'This course is not yet complete.');
  const cert = issueCert(
    enr.course.id,
    enr.course.title,
    enr.completed_at ?? nowIso(),
    (enr.course as { validity_period_days?: number | null }).validity_period_days ?? null,
  );
  return certificateDownload(cert.cert_id_text);
}

// =============================================================================
// §7 Certificates (Module 6) — learner-side READ-ONLY library + download.
// Certs are historical records (independent of the current active enrolments),
// mirroring learner-ui-packet mockup 01: 3 Active, 1 Expiring soon, 1 Expired,
// 1 Revoked. Completing a course upserts an Active cert here (via issueCert from
// completionSummary/certificatePdf) so the M14 Download button + the library
// stay consistent. Precedence: revoked > expired > expiring_soon > active.
// Dates reuse the module-level `daysFromNow` (LOAD-based, deterministic).
// =============================================================================
const CERTIFICATES: CertificateListItem[] = [
  { cert_id_text: 'CERT-ACME-2026-000142', course_id: 'crs-dpdpa', course_title: 'Data Privacy and DPDPA', issued_at: daysFromNow(-3), expires_at: daysFromNow(362), status: 'active', days_until_expiry: 362, signatory_name: 'Ananya Rao', signatory_title: 'Chief Learning Officer' },
  { cert_id_text: 'CERT-ACME-2026-000138', course_id: 'crs-harass', course_title: 'Anti-harassment at Work', issued_at: daysFromNow(-50), expires_at: daysFromNow(22), status: 'expiring_soon', days_until_expiry: 22, signatory_name: 'Ananya Rao', signatory_title: 'Chief Learning Officer' },
  { cert_id_text: 'CERT-ACME-2026-000131', course_id: 'crs-aml', course_title: 'Anti-money-laundering Basics', issued_at: daysFromNow(-35), expires_at: null, status: 'active', days_until_expiry: null, signatory_name: 'Vikram Iyer', signatory_title: 'Head of Compliance' },
  { cert_id_text: 'CERT-ACME-2025-000098', course_id: 'crs-safety', course_title: 'Workplace Safety Standards', issued_at: daysFromNow(-390), expires_at: daysFromNow(-25), status: 'expired', days_until_expiry: -25, signatory_name: 'Vikram Iyer', signatory_title: 'Head of Compliance' },
  { cert_id_text: 'CERT-ACME-2025-000071', course_id: 'crs-cyberaware', course_title: 'Cybersecurity Awareness', issued_at: daysFromNow(-470), expires_at: null, status: 'active', days_until_expiry: null, signatory_name: 'Ananya Rao', signatory_title: 'Chief Learning Officer' },
  { cert_id_text: 'CERT-ACME-2025-000054', course_id: 'crs-fincompliance', course_title: 'Financial Compliance and Reporting', issued_at: daysFromNow(-515), expires_at: daysFromNow(-150), status: 'revoked', days_until_expiry: null, signatory_name: 'Meera Krishnan', signatory_title: 'Chief Financial Officer' },
];

function certCounts(): CertCountsByStatus {
  const c: CertCountsByStatus = { active: 0, expiring_soon: 0, expired: 0, revoked: 0 };
  for (const cert of CERTIFICATES) c[cert.status] += 1;
  return c;
}

/** Idempotent-by-course: issue (or return the existing) Active cert for a
 *  just-completed course, so the M14 Download button always resolves a cert. */
function issueCert(courseId: string, courseTitle: string, issuedAt: string, validityDays: number | null): CertificateListItem {
  const existing = CERTIFICATES.find((c) => c.course_id === courseId);
  if (existing) return existing;
  const seq = String(700100 + CERTIFICATES.length);
  const cert: CertificateListItem = {
    cert_id_text: `CERT-ACME-2026-${seq}`,
    course_id: courseId,
    course_title: courseTitle,
    issued_at: issuedAt,
    expires_at: validityDays ? new Date(new Date(issuedAt).getTime() + validityDays * DAY_MS).toISOString() : null,
    status: 'active',
    days_until_expiry: validityDays,
    signatory_name: 'Ananya Rao',
    signatory_title: 'Chief Learning Officer',
  };
  CERTIFICATES.unshift(cert);
  return cert;
}

/** GET /learner/certificates — library list + counts_by_status. */
export function buildCertificates(params: URLSearchParams): LearnerResult {
  const statusFilter = (params.get('status') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const courseId = params.get('course_id');
  const limit = Number(params.get('limit') ?? '') || 0;
  let rows = CERTIFICATES.slice().sort((a, b) => b.issued_at.localeCompare(a.issued_at));
  if (courseId) rows = rows.filter((c) => c.course_id === courseId);
  if (statusFilter.length) rows = rows.filter((c) => statusFilter.includes(c.status));
  if (limit > 0) rows = rows.slice(0, limit);
  const body: CertificatesListResponse = { data: rows, counts_by_status: certCounts() };
  return ok(body);
}

/** GET /learner/certificates/{cert_id_text}/download.
 *  Live returns 302 → Bunny PDF; the mock has no binary, so the client renders
 *  the certificate inline + opens a printable version — 200 with the row is
 *  enough to drive the button loading→ready flow and surface 410/404. */
export function certificateDownload(certIdText: string): LearnerResult {
  const cert = CERTIFICATES.find((c) => c.cert_id_text === certIdText);
  if (!cert) return err(404, 'not_found', 'This certificate is not available. It may have been removed.');
  if (cert.status === 'revoked') {
    return err(410, 'certificate_revoked', 'This certificate has been revoked and can no longer be downloaded.');
  }
  return ok({ ready: true, certificate: cert });
}

// =============================================================================
// §6 Notifications
// =============================================================================
export function buildNotifications(params: URLSearchParams, userId?: string): LearnerResult {
  const unreadOnly = params.get('unread_only') === 'true';
  const since = params.get('since');
  const eventKeys = params.getAll('event_keys');
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = 20;

  // The demo notifications belong to the primary demo learner (alice). Other
  // users have none, so their bell badge stays 0 — consistent with /me's
  // per-user unreadNotificationCount. (userId undefined = keep existing behaviour.)
  const source = userId === undefined || userId === 'u-alice' ? NOTIFICATIONS : [];

  let rows = source.slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (unreadOnly) rows = rows.filter((n) => !n.is_read);
  if (since) rows = rows.filter((n) => n.created_at > since);
  if (eventKeys.length > 0) rows = rows.filter((n) => eventKeys.includes(n.event_key));

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const unreadCount = source.filter((n) => !n.is_read).length;

  const body: NotificationsResponse = {
    data: pageRows,
    unread_count: unreadCount,
    pagination: { page, page_size: pageSize, total, total_pages: totalPages },
  };
  return ok(body);
}

export function markNotificationRead(id: string): LearnerResult {
  const n = NOTIFICATIONS.find((x) => x.id === id);
  if (!n) return err(404, 'not_found', 'Notification not found.');
  if (!n.is_read) {
    n.is_read = true;
    n.read_at = nowIso();
  }
  const unreadCount = NOTIFICATIONS.filter((x) => !x.is_read).length;
  return ok({ id: n.id, is_read: true, read_at: n.read_at, unread_count: unreadCount });
}

export function markAllNotificationsRead(): LearnerResult {
  const now = nowIso();
  let marked = 0;
  for (const n of NOTIFICATIONS) {
    if (!n.is_read) {
      n.is_read = true;
      n.read_at = now;
      marked++;
    }
  }
  return ok({ marked_read_count: marked, unread_count: 0 });
}

// src/app/features/learn/models/learner.models.ts
// -----------------------------------------------------------------------------
// TypeScript contract for the Module 4 learner runtime (library, course shell,
// lesson runtimes, quiz, completion). Mirrors learner-ui-packet/api-spec.md §1–§6
// and the confirmed-live /learner/* shapes (snake_case wire format).
//
// One deliberate divergence from the packet's printed union: the quiz content
// payload is `{ quiz: QuizMeta }` (single nesting), matching the LIVE API — the
// spec's `{ quiz: { quiz: QuizMeta } }` is a doc typo. Live wins (user directive).
// -----------------------------------------------------------------------------

// ---- Shared enums -----------------------------------------------------------
export type ContentType =
  | 'video'
  | 'pdf'
  | 'text'
  | 'audio'
  | 'gallery'
  | 'youtube'
  | 'external_link'
  | 'quiz';

export type LockReason =
  | 'prev_lesson_incomplete'
  | 'prev_module_incomplete'
  | 'unlocks_on_date'
  | 'prev_lesson_and_date'
  /** SEC69: the enrolment is cancelled or expired and the course's "After access ends" setting does not open this lesson. */
  | 'access_ended';

/** SEC69: what a cancelled or expired enrolment can still open (course setting "After access ends"). */
export type ClosedAccess = 'completed_only' | 'all' | 'none';

export type LessonStatus = 'not_started' | 'in_progress' | 'completed';
export type EnrolmentStatus = 'active' | 'completed' | 'expired' | 'cancelled';
export type CompletionMethod = 'engagement' | 'override' | 'quiz_pass';
export type DripMode =
  | 'free'
  | 'sequential_lesson'
  | 'sequential_module'
  | 'scheduled'
  | 'scheduled_and_sequential';
export type CompletionRule = 'all_required' | 'percent_of_required';
export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false';

/** Standard error envelope: `{ error, message, details }`; UI switches on `error`. */
export interface LearnerApiError {
  error: string;
  message: string;
  details?: Record<string, unknown>;
}

/** List pagination envelope (my-courses, notifications). */
export interface Pagination {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

/** Compact course card used across home + my-courses. */
export interface CourseCompact {
  id: string;
  title: string;
  slug: string;
  cover_image_url: string | null;
  /** LF50: square thumbnail for the small square tiles (null: use the cover). */
  thumbnail_url?: string | null;
  duration_estimate_minutes: number | null; // LF34: null when the course has no time estimate
  lesson_count: number;
}

// ---- §1 Library + home ------------------------------------------------------
export interface ContinueLearningItem {
  enrolment_id: string;
  course: CourseCompact;
  progress_percent: number;
  /** LF59: completed required lessons and how many are required (the counts behind the percent). */
  lessons_completed_count?: number;
  total_required_lessons?: number;
  current_lesson: {
    id: string;
    title: string;
    content_type: ContentType;
    module_title: string;
  };
  due_date: string | null;
  last_accessed_at: string;
}

export interface DueSoonItem {
  enrolment_id: string;
  course: CourseCompact;
  progress_percent: number;
  due_date: string;
  /** OP231: set once the learner has opened the course ("Started" at 0%). */
  started_at?: string | null;
  days_until_due: number; // negative = overdue
  is_overdue: boolean;
}

export interface RecentlyEnrolledItem {
  enrolment_id: string;
  course: CourseCompact;
  enrolled_at: string;
}

/** LF49: an active course the learner has not started yet, with its due date. */
export interface NotStartedItem {
  enrolment_id: string;
  course: CourseCompact;
  enrolled_at: string;
  due_date: string | null;
}

export interface CompletedItem {
  enrolment_id: string;
  course: CourseCompact;
  completed_at: string;
  certificate_available: boolean; // always false in M4 (M6 ships certs)
}

export interface LearnerHomeResponse {
  continue_learning: ContinueLearningItem[];
  due_soon: DueSoonItem[];
  recently_enrolled: RecentlyEnrolledItem[];
  /** LF49: replaces recently_enrolled on Home (missing from an API older than LF49). */
  not_started?: NotStartedItem[];
  completed: CompletedItem[];
  /** OP210: every completed enrolment, earlier ones hidden from the lists after a re-enrol included (the Completed tile). */
  completed_total?: number;
  /** LF21: real tracked lesson time across the learner's courses (not cancelled), in seconds. */
  time_spent_seconds: number;
  // LF49 review (user 2026-11-14): charts and quiz results. Optional: missing from an older API.
  /** Lessons finished per IST week (Monday start), last 8 weeks, oldest first. */
  weekly_lessons?: { week_start: string; lessons: number }[];
  quiz_results?: HomeQuizResults;
  /** Required lessons done / total over active courses. */
  progress?: { lessons_done: number; lessons_total: number; active_courses: number };
  /** Up to 6 active courses, soonest due first. */
  course_progress?: HomeCourseProgress[];
}

export interface HomeQuizResult {
  quiz_title: string;
  course_title: string;
  score_percent: number;
  passed: boolean;
  submitted_at: string;
  enrolment_id: string;
  lesson_id: string | null;
}

export interface HomeQuizResults {
  /** Last 5 scored attempts, newest first. */
  recent: HomeQuizResult[];
  /** Average of the best score per quiz taken; null when none. */
  average_best_percent: number | null;
  quizzes_taken: number;
}

export interface HomeCourseProgress {
  enrolment_id: string;
  title: string;
  progress_percent: number;
  due_date: string | null;
  is_overdue: boolean;
}

export interface MyCoursesItem {
  enrolment_id: string;
  course: CourseCompact & {
    short_description: string;
    /** Null when the course has no category (LF32): the API sends `category: null`. */
    category: { id: string; name: string } | null;
  };
  status: EnrolmentStatus;
  progress_percent: number;
  lessons_completed_count: number;
  total_required_lessons: number;
  due_date: string | null;
  is_overdue: boolean;
  enrolled_at: string;
  started_at: string | null;
  completed_at: string | null;
  last_accessed_at: string | null;
}

export interface MyCoursesResponse {
  data: MyCoursesItem[];
  pagination: Pagination;
}

export type MyCoursesSortBy =
  | 'enrolled_at'
  | 'last_accessed_at'
  | 'due_date'
  | 'progress_percent'
  | 'title';

export interface MyCoursesQuery {
  status?: EnrolmentStatus[];
  /** SW69: only courses that were opened or have progress. */
  started?: boolean;
  is_overdue?: boolean;
  search?: string;
  sort_by?: MyCoursesSortBy;
  sort_dir?: 'asc' | 'desc';
  page?: number;
}

// ---- §2 Course shell --------------------------------------------------------
export interface CourseDetailResponse {
  enrolment: {
    id: string;
    status: EnrolmentStatus;
    enrolled_at: string;
    started_at: string | null;
    /** OP225: when the course was completed (on time or late against the due date). */
    completed_at?: string | null;
    due_date: string | null;
    is_overdue: boolean;
    progress_percent: number;
    current_lesson_id: string | null;
    /** LF80: where "Resume lesson" goes (the last lesson opened while not done, else the next open one). */
    resume_lesson_id?: string | null;
  };
  course: {
    id: string;
    title: string;
    slug: string;
    short_description: string;
    full_description_html: string;
    cover_image_url: string | null;
    /** LF50: square thumbnail for the phone header tile (null: use the cover). */
    thumbnail_url?: string | null;
    duration_estimate_minutes: number | null; // LF34: null when the course has no time estimate
    drip_mode: DripMode;
    completion_rule: CompletionRule;
    validity_period_days: number | null;
    /** SEC69: what this course keeps open after access ends (absent on old answers = completed_only). */
    closed_access?: ClosedAccess;
    /** OP191: the course's category for the course page's eyebrow line (null: the course has none). */
    category?: { id: string; name: string } | null;
  };
  modules: ModuleNode[];
}

export interface ModuleNode {
  id: string;
  title: string;
  position: number;
  description: string | null;
  status: LessonStatus;
  lessons_completed: number;
  total_required_lessons: number;
  completed_at: string | null;
  lessons: LessonNode[];
}

export interface LessonNode {
  id: string;
  title: string;
  content_type: ContentType;
  is_required: boolean;
  position: number;
  duration_estimate_minutes: number | null;
  /** LF28: real clip length of a video/audio lesson (null for other types or not known yet). */
  media_duration_seconds: number | null;
  description: string | null;
  // Progress state
  status: LessonStatus;
  completion_method: CompletionMethod | null;
  completed_at: string | null;
  best_score_percent: number | null; // quiz only
  // Drip state (computed at request time)
  locked: boolean;
  lock_reason: LockReason | null;
  unlock_at: string | null;
}

// ---- §2 Lesson fetch --------------------------------------------------------
/** Common lesson shell present on both unlocked + locked responses. */
export interface LessonMeta {
  id: string;
  title: string;
  content_type: ContentType;
  is_required: boolean;
  position: number;
  duration_estimate_minutes: number | null;
  description: string | null;
  module: { id: string; title: string; position: number };
}

export interface GalleryImage {
  id: string;
  storage_url: string;
  thumbnail_small_url: string;
  thumbnail_medium_url: string;
  thumbnail_large_url: string;
  caption: string | null;
  position: number;
}

export interface QuizMeta {
  id: string;
  title: string;
  instructions: string | null;
  pass_mark_percent: number;
  max_attempts: number | null; // null = unlimited
  cooldown_hours: number | null; // live sends null when no cooldown
  time_limit_minutes: number | null;
  // Live sends a string enum ('one' | 'all') rather than a count; kept wide.
  questions_per_screen: number | string;
  attempts_used: number;
  last_attempt_passed: boolean | null; // null until the first attempt
  /** OP160: after a pass, the learner may retake to improve their score (quiz setting, off by default). */
  allow_retake_after_pass?: boolean;
  /** OP160: during a cooldown, when the learner can start the next attempt; null otherwise. */
  retry_at?: string | null;
  // OP160: every setting the Rules and guidelines box describes.
  show_correct_answers?: 'always' | 'only_after_pass' | 'never';
  show_explanations?: boolean;
  randomise_question_order?: boolean;
  randomise_option_order?: boolean;
  question_count?: number;
  total_points?: number;
  has_partial_credit?: boolean;
}

// Discriminated union on lesson.content_type (each key present ⇒ that type).
export type ContentPayload =
  | { video: { bunny_video_id: string; playback_url: string; duration_seconds: number | null; thumbnail_url: string | null; min_watch_percent?: number | null } }
  | { pdf: { storage_url: string; page_count: number; thumbnail_url: string; min_pages_read?: number | null; auto_complete_on_last_page?: boolean } } // LF29
  | { text: { content_html: string } }
  | { audio: { storage_url: string; duration_seconds: number; waveform_peaks: number[]; min_listen_percent?: number | null; thumbnail_url?: string | null } }
  | { gallery: { images: GalleryImage[]; image_count?: number; min_images_viewed?: number | null } }
  | { youtube: { video_id: string; min_watch_percent?: number | null; duration_seconds?: number | null } } // OP182: length the admin's editor read
  | { external_link: { url: string; link_title: string; short_description?: string | null; open_url?: string } } // OP182: signed address through our server
  | { quiz: QuizMeta };

export type ProgressPayload =
  | (ProgressBase & { position_seconds: number; max_seen_seconds: number }) // video, audio
  | (ProgressBase & { last_page: number; max_page_reached: number }) // pdf
  | (ProgressBase & { scrolled_to_bottom: boolean }) // text
  | (ProgressBase & { position: number; max_seen: number; seen?: number[] }) // gallery; OP180: seen = images opened (places, 0-based)
  | (ProgressBase & { max_percent: number }) // youtube (OP182: also max_seen_seconds, read by the YouTube viewer only)
  | (ProgressBase & { external_link_visited: boolean; link_opened_at: string | null; link_confirmed: boolean }) // external_link
  | ProgressBase; // quiz (separate flow)

export interface ProgressBase {
  status: LessonStatus;
  time_spent_seconds: number;
  first_accessed_at: string;
  last_accessed_at: string;
}

export interface LessonResponse {
  lesson: LessonMeta;
  content: ContentPayload;
  progress: ProgressPayload;
  navigation: { previous_lesson_id: string | null; next_lesson_id: string | null };
  /** OP164: the lesson's Completion switch is Off, so opening it completed it (no rule). */
  complete_on_open?: boolean;
  /** OP164: this open completed the last required lesson, so the course is now complete. */
  course_completed?: boolean;
  locked: false;
}

export interface LessonLockedResponse {
  lesson: LessonMeta;
  locked: true;
  lock_reason: LockReason;
  unlock_at: string | null;
  blocking_lesson: { id: string; title: string } | null;
  prerequisites: {
    id: string;
    title: string;
    content_type: ContentType;
    duration_estimate_minutes: number | null;
    position: number;
    completed: boolean;
  }[];
  prerequisites_progress: { completed: number; total: number };
}

export type LessonFetchResponse = LessonResponse | LessonLockedResponse;

// ---- §3 Progress mutations --------------------------------------------------
export interface MarkCompleteBody {
  method: 'engagement' | 'override';
}

export interface CompleteResponse {
  lesson_progress: {
    lesson_id: string;
    status: 'completed';
    completion_method: 'engagement' | 'override';
    completed_at: string;
  };
  module_progress: {
    module_id: string;
    lessons_completed: number;
    total_required_lessons: number;
    status: LessonStatus;
  };
  enrolment: {
    id: string;
    progress_percent: number;
    lessons_completed_count: number;
    status: 'active' | 'completed';
  };
  course_completed: boolean;
  next_lesson_id: string | null;
  // Present only when course_completed === true:
  completed_at?: string;
  certificate_will_be_available?: boolean;
}

export type PositionSaveBody =
  | { position_seconds: number; max_seen_seconds: number; played_seconds: number; time_spent_delta_seconds: number } // video, audio
  | { last_page: number; max_page_reached: number; time_spent_delta_seconds: number } // pdf
  | { position: number; time_spent_delta_seconds: number } // gallery (OP180: the image opened; the server keeps the list)
  | { scrolled_to_bottom: boolean; time_spent_delta_seconds: number }; // text (OP182: an External link click is recorded by our server, not saved by the app)

/** OP200: a video or audio save answers with what the server counted; other types answer {}. */
export interface PositionSaveReply {
  counted_seconds?: number;
  length_seconds?: number | null;
  percent?: number | null;
  required_percent?: number;
  ready?: boolean;
}

// ---- §4 Quiz runtime --------------------------------------------------------
export interface QuestionOption {
  id: string;
  option_text: string;
}

export interface QuestionForAttempt {
  id: string;
  question_text: string;
  question_type: QuestionType;
  points: number;
  options: QuestionOption[];
}

export interface AttemptCore {
  id: string;
  quiz_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'timed_out';
  started_at: string;
  total_questions: number;
  total_points: number;
  pass_mark_percent: number;
  time_limit_minutes: number | null;
  time_limit_expires_at: string | null;
  /** OP154: the retake dialog says whether the order changes. */
  randomise_question_order?: boolean;
  randomise_option_order?: boolean;
}

export interface AttemptStartResponse {
  attempt: AttemptCore;
  questions: QuestionForAttempt[];
}

export type QuestionWithAnswer = QuestionForAttempt & {
  current_answer: { selected_option_ids: string[] };
};

export interface AttemptInProgressResponse {
  attempt: AttemptCore;
  questions: QuestionWithAnswer[];
  flagged_question_ids: string[];
}

export interface AttemptResult {
  question_id: string;
  question_text: string;
  question_type: QuestionType;
  selected_option_ids: string[];
  correct_option_ids?: string[]; // gated by show_correct_answers
  is_correct?: boolean; // gated by show_correct_answers
  points_earned: number;
  points_possible: number;
  explanation?: string; // gated by show_explanations
  /** LF13: options in words (all when answers are shown, else only the learner's picks); never is_correct. */
  options?: { id: string; option_text: string }[];
}

export interface AttemptResultResponse {
  attempt: AttemptCore & {
    status: 'submitted' | 'timed_out';
    submitted_at: string;
    score_percent: number;
    passed: boolean;
    earned_points: number;
    time_spent_seconds: number;
  };
  results: AttemptResult[];
}

export type AttemptGetResponse = AttemptInProgressResponse | AttemptResultResponse;

export interface SaveAnswersBody {
  answers: { question_id: string; selected_option_ids: string[] }[];
}

export interface FlagBody {
  question_id: string;
  flagged: boolean;
}

export interface FlagResponse {
  flagged_question_ids: string[];
}

export type RetryReason = 'passed' | 'max_attempts_reached' | 'cooldown_active' | 'eligible';

export interface RetryInfo {
  can_retry: boolean;
  reason: RetryReason;
  retry_at: string | null;
  attempts_remaining: number | null;
}

export interface SubmitResponse {
  attempt: {
    id: string;
    status: 'submitted' | 'timed_out';
    started_at: string;
    submitted_at: string;
    time_spent_seconds: number;
    score_percent: number;
    passed: boolean;
    earned_points: number;
    total_points: number;
    pass_mark_percent: number;
  };
  results: AttemptResult[];
  quiz_completion: {
    lesson_completed: boolean;
    course_completed: boolean;
    next_lesson_id: string | null;
  };
  retry_info: RetryInfo;
}

export interface AttemptHistoryItem {
  id: string;
  attempt_number: number;
  status: 'submitted' | 'timed_out' | 'abandoned';
  started_at: string;
  submitted_at: string | null;
  time_spent_seconds: number;
  score_percent: number | null;
  passed: boolean | null;
  is_best: boolean;
}

export interface AttemptHistorySummary {
  best_score_percent: number | null;
  best_attempt_id: string | null;
  passed_count: number;
  total_attempts: number;
  attempts_remaining: number | null; // null = unlimited
  can_retake: boolean;
  retake_blocked_reason: 'passed' | 'max_attempts_reached' | 'cooldown_active' | null;
}

export interface AttemptHistoryResponse {
  data: AttemptHistoryItem[];
  summary: AttemptHistorySummary;
}

// ---- §5 Course completion ---------------------------------------------------
export interface CompletionSummaryResponse {
  enrolment: {
    id: string;
    course_id: string;
    course_title: string;
    enrolled_at: string;
    completed_at: string;
    duration_days: number; // ceil((completed - enrolled)/1d), same-day = 1
  };
  stats: {
    lessons_completed: number;
    total_lessons: number;
    final_quiz: {
      quiz_id: string;
      quiz_title: string;
      best_score_percent: number;
      attempt_count: number;
      passed_at: string;
    } | null;
  };
  certificate: {
    /** LF6: none = the course gives no certificate; preparing = being prepared (no reason given); issued. */
    state: 'none' | 'preparing' | 'issued';
    available: boolean; // false in M4 (M6+ turns on)
    generated_at: string | null;
    download_url: string | null;
    expires_at: string | null;
  };
}

// ---- §6 Notifications -------------------------------------------------------
export type M4EventKey =
  | 'enrolment_created'
  | 'due_in_7_days'
  | 'due_in_2_days'
  | 'due_today'
  | 'overdue'
  | 'course_completed'
  | 'quiz_passed'
  | 're_enrolled';

export interface Notification {
  id: string;
  event_key: M4EventKey | string;
  title: string;
  body: string;
  icon: string; // Lucide icon name
  priority: 'low' | 'normal' | 'high';
  action_url: string;
  action_label: string;
  metadata: Record<string, string>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsResponse {
  data: Notification[];
  unread_count: number;
  pagination: Pagination;
}

// ---- §7 Certificates (Module 6) ---------------------------------------------
// Learner-side is READ-ONLY (no revoke/reissue). Gated by
// tenant_settings.certificates_enabled. Precedence for the status badge:
// revoked > expired > expiring_soon > active.
export type CertStatus = 'active' | 'expiring_soon' | 'expired' | 'revoked';

export interface CertCountsByStatus {
  active: number;
  expiring_soon: number;
  expired: number;
  revoked: number;
}

/** A row from GET /learner/certificates (also carries everything the detail
 *  view + inline certificate render need — there is no separate detail GET). */
export interface CertificateListItem {
  cert_id_text: string; // e.g. "CERT-ACME-2026-000142"
  course_id: string;
  course_title: string;
  issued_at: string; // ISO
  expires_at: string | null; // ISO, or null when the course has no expiry
  status: CertStatus;
  days_until_expiry: number | null; // drives the "Expiring in {N} days" badge copy
  signatory_name: string | null;
  signatory_title: string | null;
  verification_url?: string | null; // absolute public verify URL (env-correct); absent in mock data
  /** OP114: changes on every re-issue; added to the preview image URL so an old drawing is never shown from cache. */
  preview_version?: number;
}

export interface CertificatesListResponse {
  data: CertificateListItem[];
  counts_by_status: CertCountsByStatus;
}

/** Detail view model: a list item enriched with the awarding learner + tenant
 *  (from the auth/me context) for the certificate render and metadata block. */
export interface CertificateDetail extends CertificateListItem {
  awarded_to_name: string;
  tenant_name: string;
}

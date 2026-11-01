// src/app/features/learn/tokens/engagement.ts
// -----------------------------------------------------------------------------
// These thresholds decide when the Mark Complete button flips LOCKED → READY. The
// server checks the same rules on Mark Complete (SEC40, completionProblem in
// learner-runtime.service.ts), and video and audio also against real time.
//
// Frozen per design-tokens.md §4.1 / implementation-notes.md §5.1. Changing a
// threshold post-ship is a coordinated desktop+mobile release.
// -----------------------------------------------------------------------------
import type { ContentType } from '../models/learner.models';

export type EngagementMetric =
  | 'max_seen_percent'
  | 'max_page_percent'
  | 'scrolled_to_bottom'
  | 'images_viewed_percent'
  | 'max_percent'
  | 'link_opened_and_confirmed';

export interface EngagementThreshold {
  metric: EngagementMetric;
  /** Percent (0–100) for numeric metrics; `true` for boolean metrics. */
  threshold: number | true;
}

export const ENGAGEMENT_THRESHOLDS: Readonly<
  Record<ContentType, EngagementThreshold | null>
> = Object.freeze({
  video: { metric: 'max_seen_percent', threshold: 90 },
  audio: { metric: 'max_seen_percent', threshold: 85 },
  pdf: { metric: 'max_page_percent', threshold: 100 },
  text: { metric: 'scrolled_to_bottom', threshold: true },
  gallery: { metric: 'images_viewed_percent', threshold: 100 },
  youtube: { metric: 'max_percent', threshold: 90 },
  external_link: { metric: 'link_opened_and_confirmed', threshold: true },
  quiz: null, // handled by quiz submission, not engagement
});

/** Three visual states of the single Mark Complete button (design-tokens §4.2). */
export type MarkCompleteState = 'locked' | 'ready' | 'done';

/**
 * Resolve the Mark Complete button state. `engagementPercent` is the normalised
 * 0–100 signal from the viewer's EngagementTracker; boolean metrics arrive as
 * 0 or 100. Quiz lessons have no button (returns 'locked' — the UI hides it).
 */
export function markCompleteState(
  contentType: ContentType,
  engagementPercent: number,
  completed: boolean,
  overrideThreshold?: number | null,
): MarkCompleteState {
  if (completed) return 'done';
  const t = ENGAGEMENT_THRESHOLDS[contentType];
  if (!t) return 'locked'; // quiz — no engagement path
  if (t.threshold === true) return engagementPercent >= 100 ? 'ready' : 'locked';
  // Per-lesson admin config (e.g. lesson_video.min_watch_percent) overrides the
  // frozen default for numeric metrics; falls back to the default when unset.
  const eff = effectiveThreshold(t.threshold, overrideThreshold);
  return engagementPercent >= eff ? 'ready' : 'locked';
}

/** Clamp a per-lesson override (1–100) over a numeric default; ignore null/invalid. */
export function effectiveThreshold(fallback: number, override?: number | null): number {
  if (override == null || !Number.isFinite(override)) return fallback;
  return Math.max(1, Math.min(100, override));
}

/** Tooltip shown on a LOCKED Mark Complete button (flows.md §1). */
export const ENGAGEMENT_TOOLTIP: Readonly<Record<ContentType, string>> = Object.freeze({
  video: 'Watch at least 90% to mark complete',
  pdf: 'Scroll to the last page to mark complete',
  text: 'Scroll to the end to mark complete',
  audio: 'Listen to at least 85% to mark complete',
  gallery: 'View every image to mark complete',
  youtube: 'Watch at least 90% to mark complete',
  external_link: 'Open the resource, then confirm to mark complete',
  quiz: '',
});

// src/app/features/learn/tokens/content-types.ts
// -----------------------------------------------------------------------------
// Per-content-type identity (design-tokens.md §3): the label, pill colour key,
// and immersive viewer-background key for each of the 8 content types. Colours
// are locked; never per-tenant. `key` drives CSS classes like
// `.content-pill--video` (→ --pill-video-*) and `.viewer--audio` (→ --viewer-audio-*).
// -----------------------------------------------------------------------------
import type { ContentType } from '../models/learner.models';

export interface ContentTypeMeta {
  /** Uppercase-in-CSS pill label (e.g. "VIDEO"). */
  label: string;
  /** Colour key: pill uses --pill-{key}-*, viewer uses --viewer-{key}-*. */
  key: string;
  /** Inline-SVG icon key resolved by ContentPillComponent. */
  icon: string;
  /** Human sentence for aria-label, e.g. "Video lesson". */
  aria: string;
}

export const CONTENT_TYPE_META: Readonly<Record<ContentType, ContentTypeMeta>> = Object.freeze({
  video: { label: 'Video', key: 'video', icon: 'video', aria: 'Video lesson' },
  pdf: { label: 'PDF', key: 'pdf', icon: 'pdf', aria: 'PDF lesson' },
  text: { label: 'Text', key: 'text', icon: 'text', aria: 'Text lesson' },
  audio: { label: 'Audio', key: 'audio', icon: 'audio', aria: 'Audio lesson' },
  gallery: { label: 'Gallery', key: 'gallery', icon: 'gallery', aria: 'Gallery lesson' },
  youtube: { label: 'YouTube', key: 'youtube', icon: 'youtube', aria: 'YouTube lesson' },
  external_link: { label: 'Link', key: 'external', icon: 'external', aria: 'External link lesson' },
  quiz: { label: 'Quiz', key: 'quiz', icon: 'quiz', aria: 'Quiz lesson' },
});

/** Format a duration in minutes as "14 min" / "1 hr 20 min" (duration.pipe parity). */
/** LF28: a clip length in the same words everywhere: "22 sec", "1 min", "13 min 24 sec", "1 hr 5 min". */
export function formatClipLength(secs: number | null | undefined): string {
  if (secs == null || secs <= 0) return '';
  const s = Math.round(secs);
  if (s < 60) return `${s} sec`;
  const mins = Math.floor(s / 60);
  const rest = s % 60;
  if (mins >= 60) return formatDurationMinutes(Math.round(s / 60));
  return rest ? `${mins} min ${rest} sec` : `${mins} min`;
}

export function formatDurationMinutes(mins: number | null | undefined): string {
  if (mins == null || mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr`;
  return `${h} hr ${m} min`;
}

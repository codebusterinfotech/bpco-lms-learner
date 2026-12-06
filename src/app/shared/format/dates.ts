// src/app/shared/format/dates.ts
/**
 * LF44: one date style in the whole learner app, whatever the browser's language is set to.
 * Without a fixed format a US-English browser shows 5 Oct as "10/5/2026", which reads as
 * 10 May in India. Use these instead of toLocaleDateString() / toLocaleString() with no locale.
 *
 *   formatDate              "5 Oct 2026"
 *   formatDateTime          "5 Oct 2026, 3:04 PM"
 *   formatDayMonth          "5 Dec"
 *   formatDayMonthLong      "5 October"
 *   formatDayMonthLongTime  "5 October, 3:04 PM"
 *   formatDayMonthTime      "5 Oct, 3:04 PM"
 *   formatTime              "3:04 PM"
 *
 * Times are shown in the browser's own time zone, as before. Same rules as the admin app's helper.
 */
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const DAY_MONTH_LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

type DateInput = string | number | Date | null | undefined;

function toDate(v: DateInput): Date | null {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function make(fmt: (d: Date) => string) {
  return (v: DateInput, fallback = ''): string => {
    const d = toDate(v);
    return d ? fmt(d) : fallback;
  };
}

export const formatDate = make((d) => DATE.format(d));
export const formatDateTime = make((d) => `${DATE.format(d)}, ${TIME.format(d)}`);
/** "5 Dec" (OP207: module card lock line, same as the phone list chip). */
export const formatDayMonth = make((d) => DAY_MONTH.format(d));
export const formatDayMonthLong = make((d) => DAY_MONTH_LONG.format(d));
export const formatDayMonthLongTime = make((d) => `${DAY_MONTH_LONG.format(d)}, ${TIME.format(d)}`);
export const formatDayMonthTime = make((d) => `${DAY_MONTH.format(d)}, ${TIME.format(d)}`);
export const formatTime = make((d) => TIME.format(d));

// LF44: one date style everywhere, whatever the browser's language is set to.
import { formatDate, formatDateTime, formatDayMonthLong, formatDayMonthLongTime, formatDayMonthTime, formatTime } from './dates';

describe('LF44 date format', () => {
  // Built from local parts, so the test does not depend on the machine's time zone.
  const d = new Date(2026, 9, 5, 15, 4);

  it('gives the fixed shapes', () => {
    expect(formatDate(d)).toBe('5 Oct 2026');
    expect(formatDateTime(d)).toBe('5 Oct 2026, 3:04 PM');
    expect(formatDayMonthLong(d)).toBe('5 October');
    expect(formatDayMonthLongTime(d)).toBe('5 October, 3:04 PM');
    expect(formatDayMonthTime(d)).toBe('5 Oct, 3:04 PM');
    expect(formatTime(d)).toBe('3:04 PM');
  });

  it('accepts ISO text and gives the fallback for empty or bad values', () => {
    expect(formatDate(d.toISOString())).toBe('5 Oct 2026');
    expect(formatDate(null)).toBe('');
    expect(formatDate('not a date', '—')).toBe('—');
  });
});

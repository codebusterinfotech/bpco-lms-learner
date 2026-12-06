// OP202 (DEC-218 Q10 item 5; format agreed with the user 2026-12-06): the completion page's time,
// from enrolment to completion. Under a day in hours and minutes, under an hour in minutes, under a
// minute "Under 1 min"; a day or more in whole days rounded down (never more than was taken).
import { completionTimeText } from './completion-time';

const from = '2026-12-01T09:00:00.000Z';
const after = (ms: number) => new Date(new Date(from).getTime() + ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('completion time text (OP202)', () => {
  it('CT-01 under one minute gives "Under 1 min"', () => {
    expect(completionTimeText(from, after(0))).toBe('Under 1 min');
    expect(completionTimeText(from, after(59_000))).toBe('Under 1 min');
  });

  it('CT-02 under one hour gives whole minutes', () => {
    expect(completionTimeText(from, after(MIN))).toBe('1 min');
    expect(completionTimeText(from, after(45 * MIN + 30_000))).toBe('45 min');
    expect(completionTimeText(from, after(59 * MIN + 59_000))).toBe('59 min');
  });

  it('CT-03 under one day gives hours and minutes', () => {
    expect(completionTimeText(from, after(HOUR))).toBe('1 h');
    expect(completionTimeText(from, after(2 * HOUR + 15 * MIN))).toBe('2 h 15 min');
    expect(completionTimeText(from, after(23 * HOUR + 59 * MIN))).toBe('23 h 59 min');
  });

  it('CT-04 a day or more gives whole days rounded down', () => {
    expect(completionTimeText(from, after(DAY))).toBe('1 day');
    expect(completionTimeText(from, after(25 * HOUR))).toBe('1 day');
    expect(completionTimeText(from, after(3 * DAY + 20 * HOUR))).toBe('3 days');
  });

  it('CT-05 a completion time before the enrolment (clock skew) never goes negative', () => {
    expect(completionTimeText(from, after(-5 * MIN))).toBe('Under 1 min');
  });
});

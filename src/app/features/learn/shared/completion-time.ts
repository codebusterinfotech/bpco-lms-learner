// OP202 (DEC-218 Q10 item 5; format agreed with the user 2026-12-06): how long the learner took,
// from enrolment to completion, for the completion page. Under a minute "Under 1 min"; under an
// hour "45 min"; under a day "2 h 15 min" ("1 h" on the hour); a day or more in whole days rounded
// down ("1 day", "3 days"), so it never claims more time than was taken.
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function completionTimeText(enrolledAt: string, completedAt: string): string {
  const ms = Math.max(0, new Date(completedAt).getTime() - new Date(enrolledAt).getTime());
  if (ms < MIN) return 'Under 1 min';
  if (ms < HOUR) return `${Math.floor(ms / MIN)} min`;
  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    const m = Math.floor((ms % HOUR) / MIN);
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const days = Math.floor(ms / DAY);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

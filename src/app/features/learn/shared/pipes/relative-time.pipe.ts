// src/app/features/learn/shared/pipes/relative-time.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';
import { differenceInMonths, formatDistanceToNowStrict } from 'date-fns';

/**
 * "2 hours ago", "3 days ago", "13 months ago". Empty for null/invalid.
 *
 * Past 12 months we force the `month` unit so old dates read "13 months ago"
 * rather than the coarse "1 year ago" — the mockups keep month granularity
 * beyond a year (cert library, completed courses).
 */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const opts =
      Math.abs(differenceInMonths(new Date(), d)) >= 12 ? ({ unit: 'month' } as const) : {};
    return formatDistanceToNowStrict(d, { addSuffix: true, ...opts });
  }
}

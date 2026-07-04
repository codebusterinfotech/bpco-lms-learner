// src/app/features/learn/shared/pipes/relative-time.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';
import { formatDistanceToNowStrict } from 'date-fns';

/** "2 hours ago", "3 days ago". Empty for null/invalid. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return formatDistanceToNowStrict(d, { addSuffix: true });
  }
}

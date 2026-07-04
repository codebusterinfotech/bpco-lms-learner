// src/app/features/learn/shared/pipes/duration.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';
import { formatDurationMinutes } from '../../tokens/content-types';

/** "14 min", "1 hr 20 min", "1 hr". Empty string for null/0. */
@Pipe({ name: 'learnerDuration' })
export class DurationPipe implements PipeTransform {
  transform(minutes: number | null | undefined): string {
    return formatDurationMinutes(minutes);
  }
}

// src/app/features/learn/shared/pipes/score-format.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';

/** "80%" (percent) or "8 of 10" (fraction) depending on `mode`. */
@Pipe({ name: 'scoreFormat' })
export class ScoreFormatPipe implements PipeTransform {
  transform(value: number | null | undefined, mode: 'percent' | 'fraction' = 'percent', total = 0): string {
    if (value == null) return '—';
    if (mode === 'fraction') return `${value} of ${total}`;
    return `${Math.round(value)}%`;
  }
}

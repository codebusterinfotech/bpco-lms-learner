// src/app/features/learn/shared/pipes/meta-line.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';

/**
 * LF34: joins the parts of a meta line ("1 module · 3 lessons · 26 min") with " · ", skipping
 * empty parts, so a missing duration never leaves a stray or double dot.
 * Usage: {{ [a, b, c] | learnerMetaLine }}
 */
export function metaLine(parts: readonly (string | null | undefined)[]): string {
  return parts.map((p) => (p ?? '').trim()).filter(Boolean).join(' · ');
}

@Pipe({ name: 'learnerMetaLine' })
export class MetaLinePipe implements PipeTransform {
  transform(parts: readonly (string | null | undefined)[]): string {
    return metaLine(parts);
  }
}

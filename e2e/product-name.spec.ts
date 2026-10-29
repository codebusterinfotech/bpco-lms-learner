// The product is "ElevityHub", one word (user 2026-10-29). A source check (no browser):
// no page title, text, alt or aria label in the app may say "Elevity Hub" again.
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';

const SRC = resolve(__dirname, '../src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });

test('no "Elevity Hub" (two words) left in the learner app', () => {
  const hits = files(SRC)
    .filter((f) => /\.(ts|html|scss|json|webmanifest)$/.test(f) && !f.endsWith('.spec.ts'))
    .filter((f) => /elevity hub/i.test(readFileSync(f, 'utf-8'))); // any case
  expect(hits).toEqual([]);
});

// No dead links: footers point to the website's legal pages (user 2026-10-29).
test('no href="#" placeholder links left in templates', () => {
  const hits = files(SRC)
    .filter((f) => /\.(ts|html)$/.test(f) && !f.endsWith('.spec.ts'))
    .filter((f) => readFileSync(f, 'utf-8').includes('href="#"'));
  expect(hits).toEqual([]);
});

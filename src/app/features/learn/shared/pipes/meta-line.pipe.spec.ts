// Unit tests for the meta line joiner (LF34).
import { metaLine } from './meta-line.pipe';

describe('metaLine', () => {
  it('LF34 joins parts with " · " and never leaves a stray or double dot', () => {
    expect(metaLine(['1 module', '3 lessons', '26 min'])).toBe('1 module · 3 lessons · 26 min');
    expect(metaLine(['3/3 lessons', ''])).toBe('3/3 lessons');
    expect(metaLine(['3 lessons', '', '1 module'])).toBe('3 lessons · 1 module');
    expect(metaLine(['Enrolled 2 days ago', null, undefined])).toBe('Enrolled 2 days ago');
    expect(metaLine(['', ' '])).toBe('');
  });
});

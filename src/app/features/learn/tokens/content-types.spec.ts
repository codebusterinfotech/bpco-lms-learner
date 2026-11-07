// Unit tests for the length words used by the course sidebar and the lesson page (LF28).
import { formatClipLength } from './content-types';

describe('formatClipLength', () => {
  it('LF28 says a clip length the same way everywhere, never "0 min 22 sec"', () => {
    expect(formatClipLength(22)).toBe('22 sec');
    expect(formatClipLength(60)).toBe('1 min');
    expect(formatClipLength(60.4)).toBe('1 min');
    expect(formatClipLength(382)).toBe('6 min 22 sec');
    expect(formatClipLength(804)).toBe('13 min 24 sec');
    expect(formatClipLength(3900)).toBe('1 hr 5 min');
    expect(formatClipLength(0)).toBe('');
    expect(formatClipLength(null)).toBe('');
  });
});

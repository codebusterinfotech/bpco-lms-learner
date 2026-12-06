// OP205: the open lesson knows its real clip length (the server fills it from Bunny when the lesson
// opens), while the list fetched at the same moment may not have it yet. The list row takes it at once,
// so the row and the lesson header say the same ("22 sec", not the rounded estimate "1 min").
import type { CourseDetailResponse, LessonNode } from '../models/learner.models';
import { withMediaLength } from './lesson-length';

const lesson = (id: string, secs: number | null): LessonNode =>
  ({ id, title: id, content_type: 'video', duration_estimate_minutes: 1, media_duration_seconds: secs }) as LessonNode;
const course = (lessons: LessonNode[]): CourseDetailResponse =>
  ({ enrolment: {}, course: {}, modules: [{ id: 'm1', lessons }] }) as unknown as CourseDetailResponse;

describe('withMediaLength (OP205)', () => {
  it('L-02 the open lesson row takes the real length; other rows and a known length stay as they are', () => {
    const before = course([lesson('a', null), lesson('b', null), lesson('c', 40)]);
    const after = withMediaLength(before, 'a', 22);
    expect(after.modules[0].lessons.map((l) => l.media_duration_seconds)).toEqual([22, null, 40]);
    expect(before.modules[0].lessons[0].media_duration_seconds).toBeNull(); // a new object, not changed in place
    expect(withMediaLength(after, 'a', 22)).toBe(after); // nothing to change: the same object
    expect(withMediaLength(before, 'a', null)).toBe(before); // length still unknown
    expect(withMediaLength(before, 'c', 41).modules[0].lessons[2].media_duration_seconds).toBe(41);
  });
});

// src/app/features/learn/lesson/lesson-length.ts
import type { CourseDetailResponse } from '../models/learner.models';

/**
 * OP205: the open lesson knows its real clip length (the server fills it from Bunny when the lesson
 * opens), while the lesson list fetched at the same moment may not have it yet. Puts the length into
 * that lesson's list row, so the row and the lesson header say the same. Returns the same object when
 * nothing changes.
 */
export function withMediaLength(course: CourseDetailResponse, lessonId: string, seconds: number | null | undefined): CourseDetailResponse {
  if (!seconds || seconds <= 0) return course;
  const row = course.modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId);
  if (!row || row.media_duration_seconds === seconds) return course;
  return {
    ...course,
    modules: course.modules.map((m) =>
      m.lessons.some((l) => l.id === lessonId)
        ? { ...m, lessons: m.lessons.map((l) => (l.id === lessonId ? { ...l, media_duration_seconds: seconds } : l)) }
        : m,
    ),
  };
}

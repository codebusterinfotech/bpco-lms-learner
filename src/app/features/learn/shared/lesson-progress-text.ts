// LF59: one wording for learner progress. Progress counts required lessons (like the percent and
// the completion rule); when the course also has optional lessons, the text says "required".
export function lessonProgressText(done: number, required: number, hasOptional: boolean): string {
  return `${done} of ${required} ${hasOptional ? 'required ' : ''}${required === 1 ? 'lesson' : 'lessons'}`;
}

/** Required-lesson progress from a course's lesson list (course page, lesson page). */
export function requiredProgress(lessons: ReadonlyArray<{ is_required: boolean; status: string }>) {
  const required = lessons.filter((l) => l.is_required);
  const done = required.filter((l) => l.status === 'completed').length;
  return { done, required: required.length, hasOptional: lessons.length > required.length };
}

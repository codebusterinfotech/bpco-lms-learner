// Unit tests for the Mark Complete rule (OP184, batch 9): an audio lesson with no minimum of its own
// uses 90%, the same as the server (learner-runtime.service.ts), not the old 85%.
import { markCompleteState } from './engagement';

describe('markCompleteState', () => {
  it('OP184 audio with no lesson minimum needs 90% listened, like the server', () => {
    expect(markCompleteState('audio', 87, false, null)).toBe('locked');
    expect(markCompleteState('audio', 89, false, undefined)).toBe('locked');
    expect(markCompleteState('audio', 90, false, null)).toBe('ready');
  });

  it('OP184 a lesson minimum still wins over the fallback', () => {
    expect(markCompleteState('audio', 60, false, 50)).toBe('ready');
    expect(markCompleteState('audio', 95, false, 100)).toBe('locked');
  });
});

// Unit tests for the role labels shown on My Profile and the invite page.
import { roleLabel } from './profile.models';

describe('roleLabel', () => {
  it('LF23 shows the admin role as "Workspace Admin", never the internal word "tenant"', () => {
    expect(roleLabel('tenant_admin')).toBe('Workspace Admin');
    expect(roleLabel('manager')).toBe('Manager');
    expect(roleLabel('instructor')).toBe('Instructor');
    expect(roleLabel('learner')).toBe('Learner');
  });
});

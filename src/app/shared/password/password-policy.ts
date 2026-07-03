// src/app/shared/password/password-policy.ts
// Single source of truth for the learner password policy (Module 1 reset +
// Module 2 change-password / accept-invite): >=8 chars, >=1 letter, >=1 number.

export interface PasswordRuleState {
  length: boolean;
  letter: boolean;
  number: boolean;
}

export function passwordRules(value: string): PasswordRuleState {
  return {
    length: value.length >= 8,
    letter: /[A-Za-z]/.test(value),
    number: /[0-9]/.test(value),
  };
}

export function passwordValid(value: string): boolean {
  const r = passwordRules(value);
  return r.length && r.letter && r.number;
}
